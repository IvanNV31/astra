import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_NOTIFICATION_PREFERENCES, enablePush, parseNotificationPreferences, pushSupport, resolveVapidKey, syncPush, titleReminder, vapidKeyBytes, type PushEnvironment } from "./notifications.ts";

const subscription = { endpoint: "https://push.example/abc", toJSON: () => ({ keys: { p256dh: "p".repeat(20), auth: "a".repeat(10) } }), unsubscribe: async () => true };
function environment(overrides: Partial<PushEnvironment> = {}): PushEnvironment {
  return { vapidKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
    permission: () => "default", requestPermission: async () => "granted", timeZone: () => "Europe/Madrid",
    registration: async () => ({ pushManager: { getSubscription: async () => null, subscribe: async () => subscription }, showNotification: async () => {} }), ...overrides };
}

test("notification preferences recover defaults and keep valid flags", () => {
  assert.deepEqual(parseNotificationPreferences(null), DEFAULT_NOTIFICATION_PREFERENCES);
  assert.deepEqual(parseNotificationPreferences("{bad"), DEFAULT_NOTIFICATION_PREFERENCES);
  assert.deepEqual(parseNotificationPreferences(JSON.stringify({ enabled: true, lists: false, episodes: "yes" })), { ...DEFAULT_NOTIFICATION_PREFERENCES, enabled: true, lists: false });
  const title = "0d9c7c3e-6a43-4c8b-9b4e-2f1d3c4b5a69";
  const prefs = parseNotificationPreferences(JSON.stringify({ timing: { premieres: [-1440, 0, 0, -7], episodes: "x" }, byTitle: { [title]: [-30], bad: [0], [title.replace("0d", "1d")]: [] } }));
  assert.deepEqual(prefs.timing, { premieres: [-1440, 0], episodes: [-60] }, "unknown offsets are dropped, the rest sorted");
  assert.deepEqual(prefs.byTitle, { [title]: [-30], [title.replace("0d", "1d")]: [] });
  assert.deepEqual(titleReminder(prefs, title, "episodes"), { state: "custom", offsets: [-30] });
  assert.deepEqual(titleReminder(prefs, title.replace("0d", "1d"), "episodes"), { state: "off", offsets: [] });
  assert.deepEqual(titleReminder(prefs, "other", "premieres"), { state: "default", offsets: [-1440, 0] });
  assert.equal(vapidKeyBytes(environment().vapidKey).length, 65);
});

test("enabling push asks permission, subscribes and stores the subscription with language and zone", async () => {
  const calls: unknown[] = [];
  const client = { rpc: async (name: string, args: unknown) => { calls.push([name, args]); return { error: null }; } } as never;
  assert.deepEqual(await enablePush(client, environment(), DEFAULT_NOTIFICATION_PREFERENCES, "en"), { ok: true });
  assert.deepEqual(calls, [["save_push_subscription", { p_endpoint: subscription.endpoint, p_p256dh: "p".repeat(20), p_auth: "a".repeat(10),
    p_language: "en", p_time_zone: "Europe/Madrid", p_premieres: true, p_episodes: true, p_lists: true,
    p_friends: true, p_timing: { premieres: [-60], episodes: [-60] }, p_title_timing: {} }]]);
  const denied = await enablePush(client, environment({ requestPermission: async () => "denied" }), DEFAULT_NOTIFICATION_PREFERENCES, "es");
  assert.equal(denied.ok, false);
  assert.equal(pushSupport(environment({ vapidKey: "" })), "unconfigured");
  assert.equal(pushSupport(environment({ permission: () => "unsupported" })), "unsupported");
  assert.equal(pushSupport(null), "unsupported");
  assert.equal(calls.length, 1, "no subscription is stored without permission");
});

test("a subscription made with another server key is replaced, and sync never asks for permission", async () => {
  const deleted: string[] = [], calls: string[] = [];
  let unsubscribed = 0, asked = 0;
  const stale = { ...subscription, endpoint: "https://push.example/old", options: { applicationServerKey: new Uint8Array(65).buffer }, unsubscribe: async () => { unsubscribed++; return true; } };
  const client = { rpc: async (_: string, args: { p_endpoint: string }) => { calls.push(args.p_endpoint); return { error: null }; },
    from: () => ({ delete: () => ({ eq: async (_: string, value: string) => { deleted.push(value); return { error: null }; } }) }) } as never;
  const env = environment({ permission: () => "granted", requestPermission: async () => { asked++; return "granted"; },
    registration: async () => ({ pushManager: { getSubscription: async () => stale, subscribe: async () => subscription }, showNotification: async () => {} }) });
  assert.deepEqual(await syncPush(client, env, { ...DEFAULT_NOTIFICATION_PREFERENCES, enabled: true }, "es"), { ok: true });
  assert.deepEqual(deleted, ["https://push.example/old"]); assert.equal(unsubscribed, 1); assert.deepEqual(calls, [subscription.endpoint]);
  assert.equal(asked, 0);
  assert.deepEqual(await syncPush(client, env, DEFAULT_NOTIFICATION_PREFERENCES, "es"), { ok: true });
  assert.equal(calls.length, 1, "disabled devices are not resubscribed");
});

test("the VAPID key comes from the build or, if missing, from the push function", async () => {
  assert.equal(await resolveVapidKey("BuildKey", async () => { throw new Error("not called"); }), "BuildKey");
  assert.equal(await resolveVapidKey("", async () => "short"), "", "invalid keys are ignored and retried later");
  const key = environment().vapidKey;
  assert.equal(await resolveVapidKey("", async () => key), key);
});
