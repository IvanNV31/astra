import test from "node:test";
import assert from "node:assert/strict";
import { buildAgenda, eventLabel, localSlot, ReleaseScheduleLoader, scheduleKey, type ScheduleState, type ScheduledTitle } from "./release-calendar.ts";
import type { CatalogRequest, CatalogResponse, CatalogScheduleEvent } from "./catalog-client.ts";

const event = (value: Partial<CatalogScheduleEvent>): CatalogScheduleEvent => ({ kind: "episode", date: "2026-12-10", airingAt: null, season: null, episode: null, name: null, ...value });
const title = (id: string, name: string, provider: "tmdb" | "anilist" = "tmdb", mediaType: "movie" | "series" | "anime" = "series"): ScheduledTitle =>
  ({ id, name, provider, mediaType, externalId: id.replace(/\D/g, "") || "1" });

test("instants move to the viewer's local day while date-only releases never shift", () => {
  const instant = event({ airingAt: "2026-12-10T03:00:00.000Z", date: "2026-12-10" });
  assert.deepEqual(localSlot(instant, "America/Panama"), { day: "2026-12-09", time: "22:00" });
  assert.deepEqual(localSlot(instant, "Asia/Tokyo"), { day: "2026-12-10", time: "12:00" });
  assert.deepEqual(localSlot(event({ date: "2026-12-10" }), "Pacific/Kiritimati"), { day: "2026-12-10", time: null });
});

test("agenda groups events by local day and separates undated, failed and pending titles", () => {
  const a = title("a1", "Andor"), b = title("b2", "Bleach", "anilist", "anime"), c = title("c3", "Sin fecha"), d = title("d4", "Caída"), e = title("e5", "Cargando");
  const schedules = new Map<string, ScheduleState>([
    [scheduleKey(a), { status: "ready", events: [event({ date: "2026-12-10", season: 2, episode: 1 }), event({ date: "2026-12-17", season: 2, episode: 2 })] }],
    [scheduleKey(b), { status: "ready", events: [event({ airingAt: "2026-12-10T15:00:00.000Z", date: "2026-12-10", episode: 5 })] }],
    [scheduleKey(c), { status: "ready", events: [] }],
    [scheduleKey(d), { status: "error", message: "x" }],
    [scheduleKey(e), { status: "loading" }],
  ]);
  const agenda = buildAgenda([a, b, c, d, e], schedules, "America/Panama");
  assert.deepEqual(agenda.days, ["2026-12-10", "2026-12-17"]);
  assert.deepEqual(agenda.byDay.get("2026-12-10")?.map(entry => [entry.title.name, entry.time]), [["Andor", null], ["Bleach", "10:00"]]);
  assert.deepEqual(agenda.undated.map(item => item.name), ["Sin fecha"]);
  assert.deepEqual(agenda.failed.map(item => item.name), ["Caída"]);
  assert.equal(agenda.pending, 1);
});

test("two accounts with different followed titles get isolated agendas from shared public schedules", () => {
  const shared = new Map<string, ScheduleState>([[scheduleKey(title("1", "Uno")), { status: "ready", events: [event({ date: "2026-12-12" })] }],
    [scheduleKey(title("2", "Dos")), { status: "ready", events: [event({ date: "2026-12-13" })] }]]);
  assert.deepEqual(buildAgenda([title("1", "Uno")], shared).days, ["2026-12-12"]);
  assert.deepEqual(buildAgenda([title("2", "Dos")], shared).days, ["2026-12-13"]);
  assert.deepEqual(buildAgenda([], shared).days, []);
});

test("labels distinguish premieres, numbered episodes and movie releases", () => {
  assert.equal(eventLabel(event({ season: 3, episode: 1 }), "series"), "Estreno T3");
  assert.equal(eventLabel(event({ season: 3, episode: 4 }), "series"), "T3 · E4");
  assert.equal(eventLabel(event({ episode: 12 }), "anime"), "Episodio 12");
  assert.equal(eventLabel(event({ kind: "release" }), "movie"), "Estreno");
});

test("loader limits concurrency, does not repeat requests and retries only failures", async () => {
  const calls: CatalogRequest[] = [];
  let active = 0, peak = 0;
  const loader = new ReleaseScheduleLoader(async request => {
    calls.push(request); active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    if (request.action !== "schedule") throw new Error("bad");
    if (request.id === "3" && calls.filter(call => call.action === "schedule" && call.id === "3").length === 1) throw new Error("Sin conexión");
    return { data: { action: "schedule", id: request.id, status: null, events: [event({ date: `2026-12-1${request.id}` })] },
      meta: { provider: request.provider, language: request.language, cache: "miss", expiresAt: "2026-12-10T00:00:00Z" } } satisfies CatalogResponse;
  }, 2);
  const titles = ["1", "2", "3", "4"].map(id => title(id, `T${id}`));
  loader.ensure(titles); loader.ensure(titles);
  const settled = () => [...loader.getSnapshot().values()].every(state => state.status !== "loading");
  while (!settled()) await new Promise(resolve => setTimeout(resolve, 2));
  assert.equal(calls.length, 4); assert.equal(peak, 2);
  assert.deepEqual(loader.getSnapshot().get(scheduleKey(titles[2])), { status: "error", message: "Sin conexión" });
  loader.retry(titles);
  while (!settled()) await new Promise(resolve => setTimeout(resolve, 2));
  assert.equal(calls.length, 5); assert.equal(loader.getSnapshot().get(scheduleKey(titles[2]))?.status, "ready");
  loader.dispose();
});
