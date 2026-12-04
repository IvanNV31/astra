import { test } from "node:test";
import assert from "node:assert/strict";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { AuthController, ProfileLoadError, authErrorMessage, type AuthPort } from "./auth-controller.ts";

const user = (id = "alice"): User => ({ id, aud: "authenticated", role: "authenticated",
  app_metadata: {}, user_metadata: {}, created_at: "2026-12-02T00:00:00Z" });
const session = (id = "alice"): Session => ({ user: user(id), access_token: `token-${id}`,
  refresh_token: "test-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 });
const flush = () => new Promise(resolve => setTimeout(resolve, 5));

class FakeAuth implements AuthPort {
  session: Session | null = null;
  error: { message: string; status?: number } | null = null;
  callback: ((event: AuthChangeEvent, value: Session | null) => void) | null = null;
  getUser = async () => ({ data: { user: this.session?.user ?? null }, error: this.error });
  getSession = async () => ({ data: { session: this.session }, error: this.error });
  signInWithPassword = async () => ({ data: { session: this.session }, error: this.error });
  signOut = async () => {
    this.session = null; this.callback?.("SIGNED_OUT", null); return { error: this.error };
  };
  onAuthStateChange(callback: (event: AuthChangeEvent, value: Session | null) => void) {
    this.callback = callback;
    return { data: { subscription: { unsubscribe: () => { this.callback = null; } } } };
  }
}
function setup(port: AuthPort | null) {
  const activated: string[] = [];
  let cleared = 0;
  const controller = new AuthController(port, { activate: user => activated.push(user.id), clear: () => { cleared++; } });
  return { controller, activated, clears: () => cleared, stop: controller.start() };
}

test("missing configuration and absent sessions never unlock private screens", async () => {
  const missing = setup(null);
  assert.equal(missing.controller.getSnapshot().status, "unavailable");
  missing.stop();
  const anonymous = setup(new FakeAuth());
  await flush();
  assert.equal(anonymous.controller.getSnapshot().status, "signed-out");
  assert.deepEqual(anonymous.activated, []);
  anonymous.stop();
});
test("restoring a session waits for server user verification", async () => {
  const auth = new FakeAuth(); auth.session = session();
  let resolve!: (value: Awaited<ReturnType<AuthPort["getUser"]>>) => void;
  auth.getUser = () => new Promise(done => { resolve = done; });
  const app = setup(auth);
  await flush();
  assert.equal(app.controller.getSnapshot().status, "loading");
  assert.deepEqual(app.activated, []);
  resolve({ data: { user: user() }, error: null });
  await flush();
  assert.equal(app.controller.getSnapshot().status, "signed-in");
  assert.deepEqual(app.activated, ["alice"]);
  app.stop();
});
test("a stale server response cannot reopen the app after logout", async () => {
  const auth = new FakeAuth(); auth.session = session();
  let resolve!: (value: Awaited<ReturnType<AuthPort["getUser"]>>) => void;
  auth.getUser = () => new Promise(done => { resolve = done; });
  const app = setup(auth); await flush();
  await app.controller.signOut();
  resolve({ data: { user: user() }, error: null }); await flush();
  assert.equal(app.controller.getSnapshot().status, "signed-out");
  assert.deepEqual(app.activated, []);
  app.stop();
});
test("mismatched stored identity is rejected even if the server returns a user", async () => {
  const auth = new FakeAuth(); auth.session = session();
  auth.getUser = async () => ({ data: { user: user("bob") }, error: null });
  const app = setup(auth); await flush();
  assert.equal(app.controller.getSnapshot().status, "signed-out");
  assert.deepEqual(app.activated, []);
  app.stop();
});
test("account changes clear previous private state before the next verification", async () => {
  const auth = new FakeAuth(); auth.session = session();
  const app = setup(auth); await flush();
  const before = app.clears();
  auth.session = session("bob"); auth.callback?.("SIGNED_IN", auth.session);
  assert.equal(app.controller.getSnapshot().status, "loading");
  assert.ok(app.clears() > before);
  await flush(); assert.equal(app.controller.getSnapshot().user?.id, "bob");
  app.stop();
});
test("logout clears private state immediately even if server revocation fails", async () => {
  const auth = new FakeAuth(); auth.session = session();
  const app = setup(auth); await flush();
  auth.signOut = async () => { throw new Error("Offline"); };
  await app.controller.signOut();
  assert.equal(app.controller.getSnapshot().status, "signed-out");
  assert.equal(app.controller.getSnapshot().user, null);
  assert.match(app.controller.getSnapshot().message, /este navegador/);
  assert.ok(app.clears() > 0);
  app.stop();
});
test("a network failure hides private UI and supports restoring after retry", async () => {
  const auth = new FakeAuth(); auth.session = session(); auth.error = { message: "Offline" };
  const app = setup(auth); await flush();
  assert.equal(app.controller.getSnapshot().status, "unavailable");
  assert.equal(app.controller.getSnapshot().user, null);
  auth.error = null; await app.controller.restore();
  assert.equal(app.controller.getSnapshot().status, "signed-in");
  app.stop();
});
test("expired or revoked refresh tokens require signing in again", async () => {
  const auth = new FakeAuth(); auth.error = { message: "Invalid refresh token", status: 400 };
  const app = setup(auth); await flush();
  assert.equal(app.controller.getSnapshot().status, "signed-out");
  assert.match(app.controller.getSnapshot().message, /sesión terminó/);
  app.stop();
});
test("authentication errors distinguish confirmation and rate limits without revealing accounts", () => {
  assert.match(authErrorMessage({ message: "private", status: 400, code: "email_not_confirmed" }), /Confirma/);
  assert.match(authErrorMessage({ message: "private", status: 429 }), /Demasiados/);
  assert.equal(authErrorMessage({ message: "account not found", code: "invalid_credentials" }),
    authErrorMessage({ message: "password incorrect", code: "invalid_credentials" }));
});

test("private UI waits for its real profile and a pending profile cannot resurrect logout", async () => {
  const auth = new FakeAuth(); auth.session = session();
  let resolve!: (user: User) => void;
  const activated: string[] = [];
  const controller = new AuthController(auth, { clear() {}, activate: user => activated.push(user.id),
    identity: () => new Promise(done => { resolve = done; }) });
  const stop = controller.start(); await flush();
  assert.equal(controller.getSnapshot().status, "loading");
  await controller.signOut(); resolve(user()); await flush();
  assert.equal(controller.getSnapshot().status, "signed-out");
  assert.deepEqual(activated, []); stop();
});
test("a missing profile fails closed and can be retried", async () => {
  const auth = new FakeAuth(); auth.session = session(); let fail = true;
  const controller = new AuthController(auth, { clear() {}, activate() {}, identity: async value => {
    if (fail) throw new ProfileLoadError("missing"); return value;
  } });
  const stop = controller.start(); await flush();
  assert.equal(controller.getSnapshot().status, "profile-error");
  assert.match(controller.getSnapshot().message, /No encontramos tu perfil/);
  fail = false; await controller.restore();
  assert.equal(controller.getSnapshot().status, "signed-in"); stop();
});

test("profile errors keep raw backend details private and can sign out without a profile", async () => {
  const auth = new FakeAuth(); auth.session = session();
  const app = new AuthController(auth, { clear() {}, activate() {}, identity: async () => { throw new Error("SQL secret details"); } });
  const stop = app.start(); await flush();
  assert.equal(app.getSnapshot().status, "profile-error");
  assert.equal(app.getSnapshot().user, null);
  assert.match(app.getSnapshot().message, /No pudimos cargar tu perfil/);
  assert.doesNotMatch(app.getSnapshot().message, /SQL|secret/);
  await app.signOut();
  assert.equal(app.getSnapshot().status, "signed-out");
  assert.equal(auth.session, null); stop();
});
