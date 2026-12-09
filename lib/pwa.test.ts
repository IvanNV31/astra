import test from "node:test";
import assert from "node:assert/strict";
import { installPlatform, PwaController, type PwaEnvironment, type RegistrationLike, type WorkerLike } from "./pwa.ts";

class Target {
  listeners = new Map<string, Set<(event: Event) => void>>();
  addEventListener(type: string, listener: (event: Event) => void) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(listener); }
  removeEventListener(type: string, listener: (event: Event) => void) { this.listeners.get(type)?.delete(listener); }
  fire(type: string, event: Event = new Event(type)) { this.listeners.get(type)?.forEach(listener => listener(event)); }
  count() { return [...this.listeners.values()].reduce((total, set) => total + set.size, 0); }
}
class Worker extends Target implements WorkerLike { state = "installing"; messages: unknown[] = []; postMessage(message: unknown) { this.messages.push(message); } }
function environment(options: { controller?: boolean; secure?: boolean; standalone?: boolean; ua?: string } = {}) {
  const window = Object.assign(new Target(), { reloads: 0, location: { reload: () => { window.reloads++; } } });
  const registration = Object.assign(new Target(), { waiting: null as Worker | null, installing: null as Worker | null, updates: 0, async update() { registration.updates++; } });
  const container = Object.assign(new Target(), { controller: options.controller ? {} : null, registered: "",
    async register(url: string) { container.registered = url; return registration as RegistrationLike; } });
  const env: PwaEnvironment = { window, secure: options.secure ?? true, standalone: () => options.standalone ?? false, register: true,
    navigator: { onLine: true, userAgent: options.ua ?? "Mozilla/5.0 (X11; Linux x86_64) Chrome/130", serviceWorker: container } };
  return { env, window, registration, container };
}
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test("platform detection covers iPhone, iPadOS desktop mode, Android and desktop", () => {
  assert.equal(installPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "ios");
  assert.equal(installPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari", 5), "ios");
  assert.equal(installPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari", 0), "desktop");
  assert.equal(installPlatform("Mozilla/5.0 (Linux; Android 15; Pixel 7) Chrome/130"), "android");
});

test("offline and online events toggle the explicit connection state", () => {
  const { env, window } = environment();
  const pwa = new PwaController(env); const stop = pwa.start();
  window.fire("offline"); assert.equal(pwa.getSnapshot().online, false);
  window.fire("online"); assert.equal(pwa.getSnapshot().online, true);
  stop(); assert.equal(window.count(), 0);
});

test("first install does not offer an update or reload; a later version waits for consent then reloads once", async () => {
  const fresh = environment();
  const first = new PwaController(fresh.env); first.start(); await tick();
  assert.equal(fresh.container.registered, "/sw.js");
  const installing = new Worker(); fresh.registration.installing = installing; fresh.registration.fire("updatefound");
  installing.state = "installed"; installing.fire("statechange");
  fresh.container.fire("controllerchange");
  assert.equal(first.getSnapshot().updateReady, false); assert.equal(fresh.window.reloads, 0);

  const later = environment({ controller: true });
  const pwa = new PwaController(later.env); pwa.start(); await tick();
  assert.equal(pwa.applyUpdate(), false);
  const next = new Worker(); later.registration.installing = next; later.registration.fire("updatefound");
  next.state = "installed"; next.fire("statechange");
  assert.equal(pwa.getSnapshot().updateReady, true);
  later.registration.waiting = next;
  assert.equal(pwa.applyUpdate(), true); assert.deepEqual(next.messages, [{ type: "SKIP_WAITING" }]);
  later.container.fire("controllerchange"); later.container.fire("controllerchange");
  assert.equal(later.window.reloads, 1);
  await pwa.checkForUpdate(); assert.equal(later.registration.updates, 1);
});

test("install prompt is deferred, used once and installed state is detected", async () => {
  const { env, window } = environment();
  const pwa = new PwaController(env); pwa.start();
  assert.equal(await pwa.promptInstall(), "unavailable");
  let prevented = false, prompted = 0;
  const event = Object.assign(new Event("beforeinstallprompt"), { preventDefault() { prevented = true; }, async prompt() { prompted++; }, userChoice: Promise.resolve({ outcome: "accepted" as const }) });
  window.fire("beforeinstallprompt", event);
  assert.equal(prevented, true); assert.equal(pwa.getSnapshot().canPrompt, true);
  assert.equal(await pwa.promptInstall(), "accepted"); assert.equal(prompted, 1);
  assert.deepEqual([pwa.getSnapshot().canPrompt, pwa.getSnapshot().installed], [false, true]);
  assert.equal(await pwa.promptInstall(), "unavailable");
  const other = environment(); const second = new PwaController(other.env); second.start();
  other.window.fire("appinstalled"); assert.equal(second.getSnapshot().installed, true);
  assert.equal(new PwaController(environment({ standalone: true }).env).getSnapshot().installed, true);
});

test("insecure contexts never register a service worker", async () => {
  const { env, container } = environment({ secure: false });
  const pwa = new PwaController(env); pwa.start(); await tick();
  assert.equal(pwa.getSnapshot().supported, false); assert.equal(container.registered, "");
});
