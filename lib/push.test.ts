import test from "node:test";
import assert from "node:assert/strict";
import { createPushHandler, dayIn, planNotifications, validPushEndpoint, zonedInstant, type PushCandidate } from "../supabase/functions/_shared/push-handler.ts";

const subscription = { id: "s1", userId: "u1", endpoint: "https://fcm.googleapis.com/fcm/send/fixture", p256dh: "p".repeat(20), auth: "a".repeat(10),
  language: "es" as const, timeZone: "America/Mexico_City", premieres: true, episodes: true, lists: true,
  timing: { premieres: [0], episodes: [0] } };
const candidate = (overrides: Partial<PushCandidate> = {}): PushCandidate => ({ subscription, invitations: [], titles: [{ id: "t1", name: "Serie", mediaType: "series", events: [
  { kind: "episode", date: "2026-12-13", airingAt: null, season: 2, episode: 4, name: null },
  { kind: "episode", date: "2026-12-14", airingAt: null, season: 2, episode: 5, name: null },
  { kind: "episode", date: "2026-12-13", airingAt: null, season: 3, episode: 1, name: null },
] }], ...overrides });
// Date-only events are announced from 09:00 local: 15:00Z in Mexico City.
const now = new Date("2026-12-13T15:05:00Z");

test("push plans the reminders each device programmed, in its time zone and categories", () => {
  assert.equal(dayIn(new Date("2026-12-14T03:00:00Z"), "America/Mexico_City"), "2026-12-13");
  assert.equal(dayIn(now, "Not/AZone"), "2026-12-13");
  assert.equal(zonedInstant("2026-03-08", "09:00", "America/New_York")?.toISOString(), "2026-03-08T13:00:00.000Z", "daylight saving is applied");
  assert.equal(zonedInstant("2026-12-13", "09:00", "Not/AZone")?.toISOString(), "2026-12-13T09:00:00.000Z");
  const bodies = (value: PushCandidate, at = now) => planNotifications(value, at).map(message => message.body);
  assert.deepEqual(bodies(candidate()), ["T2 · E4 · hoy", "Estreno de la T3 · hoy"]);
  assert.deepEqual(bodies(candidate({ subscription: { ...subscription, premieres: false } })), ["T2 · E4 · hoy"]);
  assert.deepEqual(bodies(candidate(), new Date("2026-12-13T15:30:00Z")), [], "late reminders are not sent");
  // Default (1 hour before) when the device never chose a time; a day before announces tomorrow.
  assert.deepEqual(bodies(candidate({ subscription: { ...subscription, timing: null } }), new Date("2026-12-13T14:01:00Z")), ["T2 · E4 · hoy", "Estreno de la T3 · hoy"]);
  assert.deepEqual(bodies(candidate({ subscription: { ...subscription, timing: { premieres: [], episodes: [-1440] } } })), ["T2 · E5 · mañana"]);
  // A title's own setting wins, and an empty list silences it.
  assert.deepEqual(bodies(candidate({ subscription: { ...subscription, titleTiming: { t1: [] } } })), []);
  assert.deepEqual(bodies(candidate({ subscription: { ...subscription, timing: { premieres: [], episodes: [] }, titleTiming: { t1: [0, -1440] } } })),
    ["T2 · E4 · hoy", "T2 · E5 · mañana", "Estreno de la T3 · hoy"]);
  const english = planNotifications(candidate({ subscription: { ...subscription, language: "en", episodes: false }, invitations: [{ listId: "l1", name: "Finde" }],
    friendRequests: [{ userId: "u9", username: "ana" }] }), now);
  assert.deepEqual(english.map(message => message.body), ["Season 3 premiere · today", "You were invited to “Finde”.", "@ana wants to be your friend on Astra."]);
  assert.equal(planNotifications(candidate({ subscription: { ...subscription, friends: false }, friendRequests: [{ userId: "u9", username: "ana" }] }), now).length, 2);
  const timed = (timing: number[]) => candidate({ subscription: { ...subscription, timing: { premieres: timing, episodes: timing } },
    titles: [{ id: "t2", name: "Anime", mediaType: "anime", events: [{ kind: "episode", date: "2026-12-13", airingAt: "2026-12-13T23:00:00Z", season: null, episode: 7, name: null }] }] });
  assert.deepEqual(bodies(timed([-30, -120]), new Date("2026-12-13T22:31:00Z")), ["Episodio 7 · en 30 min"]);
  assert.deepEqual(bodies(timed([0]), new Date("2026-12-13T22:59:00Z")), [], "exact times are not announced early");
  assert.deepEqual(bodies(timed([0]), new Date("2026-12-13T23:02:00Z")), ["Episodio 7 · ya disponible"]);
  assert.deepEqual(bodies(timed([-120]), new Date("2026-12-13T21:00:00Z")), ["Episodio 7 · en 2 h"]);
});

test("push function publishes only its public key to the app", async () => {
  const backend = { candidates: async () => [], claim: async () => true, release: async () => {}, remove: async () => {} };
  const configured = createPushHandler({ secret: "s", publicKey: "BPublicKey", backend, send: async () => "sent" });
  const response = await configured(new Request("https://f.example"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(await response.json(), { publicKey: "BPublicKey" });
  assert.equal((await createPushHandler({ backend, send: async () => "sent" })(new Request("https://f.example"))).status, 503);
  assert.equal((await configured(new Request("https://f.example", { method: "PUT" }))).status, 405);
});

test("push handler requires the cron secret, sends once per device and drops expired endpoints", async () => {
  const claimed = new Set<string>(), removed: string[] = [], sent: string[] = [];
  let gone = false;
  const handler = createPushHandler({ secret: "cron-secret", now: () => now,
    backend: { candidates: async () => [candidate()], claim: async (user, key) => !claimed.has(key) && !!claimed.add(key), release: async (_, key) => { claimed.delete(key); }, remove: async id => { removed.push(id); } },
    send: async (_, message) => { if (gone) return "gone"; sent.push(message.body); return "sent"; } });
  const call = (secret?: string) => handler(new Request("https://f.example", { method: "POST", headers: secret ? { "x-astra-cron": secret } : {} }));
  assert.equal((await call()).status, 401);
  assert.equal((await call("wrong-secre")).status, 401);
  assert.deepEqual(await (await call("cron-secret")).json(), { subscriptions: 1, sent: 2, skipped: 0, failed: 0, removed: 0 });
  assert.deepEqual(await (await call("cron-secret")).json(), { subscriptions: 1, sent: 0, skipped: 2, failed: 0, removed: 0 });
  claimed.clear(); gone = true;
  assert.deepEqual(await (await call("cron-secret")).json(), { subscriptions: 1, sent: 0, skipped: 0, failed: 0, removed: 1 });
  assert.deepEqual(removed, ["s1"]); assert.equal(claimed.size, 0);
  assert.equal(sent.length, 2);
});

test("push endpoints cannot target local networks or arbitrary HTTPS servers", () => {
  for (const endpoint of ["https://fcm.googleapis.com/fcm/send/device", "https://updates.push.services.mozilla.com/wpush/v2/device", "https://web.push.apple.com/device", "https://cloud.notify.windows.com/device"]) assert.equal(validPushEndpoint(endpoint), true);
  for (const endpoint of ["https://127.0.0.1/private", "https://localhost/private", "https://fcm.googleapis.com.attacker.test/a", "https://attacker.test/a", "https://user@fcm.googleapis.com/a", "https://fcm.googleapis.com:8443/a", "http://fcm.googleapis.com/a"]) assert.equal(validPushEndpoint(endpoint), false);
});
test("an unexpected push transport exception releases its claim and allows retry", async () => {
  let released = 0;
  const handler = createPushHandler({ secret: "fixture", now: () => now,
    backend: { candidates: async () => [candidate()], claim: async () => true, release: async () => { released++; }, remove: async () => {} },
    send: async () => { throw new Error("transport failed"); } });
  const response = await handler(new Request("https://example.test", { method: "POST", headers: { "x-astra-cron": "fixture" } }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).failed, 2);
  assert.equal(released, 2);
});
