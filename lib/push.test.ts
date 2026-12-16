import test from "node:test";
import assert from "node:assert/strict";
import { createPushHandler, dayIn, planNotifications, validPushEndpoint, type PushCandidate } from "../supabase/functions/_shared/push-handler.ts";

const subscription = { id: "s1", userId: "u1", endpoint: "https://fcm.googleapis.com/fcm/send/fixture", p256dh: "p".repeat(20), auth: "a".repeat(10),
  language: "es" as const, timeZone: "America/Mexico_City", premieres: true, episodes: true, lists: true };
const candidate = (overrides: Partial<PushCandidate> = {}): PushCandidate => ({ subscription, invitations: [], titles: [{ id: "t1", name: "Serie", mediaType: "series", events: [
  { kind: "episode", date: "2026-12-13", airingAt: null, season: 2, episode: 4, name: null },
  { kind: "episode", date: "2026-12-14", airingAt: null, season: 2, episode: 5, name: null },
  { kind: "episode", date: "2026-12-13", airingAt: null, season: 3, episode: 1, name: null },
] }], ...overrides });
const now = new Date("2026-12-13T18:00:00Z");

test("push plans only today's events in the subscriber's time zone and respects categories", () => {
  assert.equal(dayIn(new Date("2026-12-14T03:00:00Z"), "America/Mexico_City"), "2026-12-13");
  assert.equal(dayIn(now, "Not/AZone"), "2026-12-13");
  assert.deepEqual(planNotifications(candidate(), now).map(message => message.body), ["Nuevo episodio hoy: T2 · E4", "Estreno de la T3 hoy"]);
  assert.deepEqual(planNotifications(candidate({ subscription: { ...subscription, premieres: false } }), now).map(message => message.body), ["Nuevo episodio hoy: T2 · E4"]);
  const english = planNotifications(candidate({ subscription: { ...subscription, language: "en", episodes: false }, invitations: [{ listId: "l1", name: "Finde" }] }), now);
  assert.deepEqual(english.map(message => message.body), ["Season 3 premieres today", "You were invited to “Finde”."]);
  const future = candidate({ titles: [{ id: "t2", name: "Anime", mediaType: "anime", events: [{ kind: "episode", date: "2026-12-13", airingAt: "2026-12-13T23:00:00Z", season: null, episode: 7, name: null }] }] });
  assert.equal(planNotifications(future, now).length, 0, "exact times are announced once aired");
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
