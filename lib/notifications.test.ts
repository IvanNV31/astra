import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_NOTIFICATION_PREFERENCES, enablePush, parseNotificationPreferences, pushSupport, vapidKeyBytes, type PushEnvironment } from "./notifications.ts";

const subscription = { endpoint: "https://push.example/abc", toJSON: () => ({ keys: { p256dh: "p".repeat(20), auth: "a".repeat(10) } }), unsubscribe: async () => true };
function environment(overrides: Partial<PushEnvironment> = {}): PushEnvironment {
  return { vapidKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
    permission: () => "default", requestPermission: async () => "granted", timeZone: () => "Europe/Madrid",
    registration: async () => ({ pushManager: { getSubscription: async () => null, subscribe: async () => subscription }, showNotification: async () => {} }), ...overrides };
}

test("notification preferences recover defaults and keep valid flags", () => {
  assert.deepEqual(parseNotificationPreferences(null), DEFAULT_NOTIFICATION_PREFERENCES);
  assert.deepEqual(parseNotificationPreferences("{bad"), DEFAULT_NOTIFICATION_PREFERENCES);
  assert.deepEqual(parseNotificationPreferences(JSON.stringify({ enabled: true, lists: false, episodes: "yes" })), { enabled: true, premieres: true, episodes: true, lists: false });
  assert.equal(vapidKeyBytes(environment().vapidKey).length, 65);
});

test("enabling push asks permission, subscribes and stores the subscription with language and zone", async () => {
  const calls: unknown[] = [];
  const client = { rpc: async (name: string, args: unknown) => { calls.push([name, args]); return { error: null }; } } as never;
  assert.deepEqual(await enablePush(client, environment(), DEFAULT_NOTIFICATION_PREFERENCES, "en"), { ok: true });
  assert.deepEqual(calls, [["save_push_subscription", { p_endpoint: subscription.endpoint, p_p256dh: "p".repeat(20), p_auth: "a".repeat(10),
    p_language: "en", p_time_zone: "Europe/Madrid", p_premieres: true, p_episodes: true, p_lists: true }]]);
  const denied = await enablePush(client, environment({ requestPermission: async () => "denied" }), DEFAULT_NOTIFICATION_PREFERENCES, "es");
  assert.equal(denied.ok, false);
  assert.equal(pushSupport(environment({ vapidKey: "" })), "unconfigured");
  assert.equal(pushSupport(environment({ permission: () => "unsupported" })), "unsupported");
  assert.equal(pushSupport(null), "unsupported");
  assert.equal(calls.length, 1, "no subscription is stored without permission");
});
