import { test } from "node:test";
import assert from "node:assert/strict";
import { requestPasswordRecovery, recoverPassword } from "./password-recovery.ts";
type Client = Parameters<typeof recoverPassword>[0];
const email = "qa@example.test";
const password = "Recovery-test-123!";
function client(options: { verify?: unknown; update?: unknown; fail?: boolean } = {}) {
  const calls: { name: string; input: unknown }[] = [];
  const auth = {
    resetPasswordForEmail: async (input: unknown) => { calls.push({ name: "request", input }); return { error: null }; },
    verifyOtp: async (input: unknown) => {
      calls.push({ name: "verify", input });
      if (options.fail) throw new Error("private-provider-data");
      return options.verify ?? { data: { session: { user: { email } } }, error: null };
    },
    updateUser: async (input: unknown) => {
      calls.push({ name: "update", input });
      return options.update ?? { data: { user: { email } }, error: null };
    },
    signOut: async (input: unknown) => { calls.push({ name: "logout", input }); return { error: null }; },
  };
  return { value: { auth } as unknown as Client, calls };
}
test("recovery uses the recovery request and token type, then clears only its isolated session", async () => {
  const c = client();
  assert.equal((await requestPasswordRecovery(c.value, " " + email + " ")).error, null);
  assert.equal((await recoverPassword(c.value, email, "0012-3456", password, password)).error, null);
  assert.deepEqual(c.calls, [
    { name: "request", input: email },
    { name: "verify", input: { email, token: "00123456", type: "recovery" } },
    { name: "update", input: { password } },
    { name: "logout", input: { scope: "local" } },
  ]);
});
test("invalid email, code or mismatched password cannot verify or change a credential", async () => {
  const c = client();
  assert.match((await requestPasswordRecovery(c.value, "bad@")).error!, /correo válido/);
  for (const [code, pass, repeated] of [["1234", password, password], ["12345678", "short", "short"], ["12345678", password, "different"]]) {
    assert.ok((await recoverPassword(c.value, email, code, pass, repeated)).error);
  }
  assert.deepEqual(c.calls, []);
});
test("expired code, foreign identity and absent session fail closed without updating a password", async () => {
  for (const verify of [
    { data: { session: null }, error: { code: "otp_expired", message: "private" } },
    { data: { session: null }, error: null },
    { data: { session: { user: { email: "other@example.test" } } }, error: null },
  ]) {
    const c = client({ verify });
    assert.ok((await recoverPassword(c.value, email, "12345678", password, password)).error);
    assert.equal(c.calls.some(call => call.name === "update"), false);
    assert.equal(c.calls.at(-1)?.name, "logout");
  }
});
test("transport and update failures do not disclose provider details or report success", async () => {
  for (const options of [
    { fail: true },
    { update: { data: { user: null }, error: { code: "same_password", message: "private" } } },
    { update: { data: { user: null }, error: null } },
  ]) {
    const c = client(options);
    const result = await recoverPassword(c.value, email, "12345678", password, password);
    assert.ok(result.error); assert.doesNotMatch(result.error, /private/);
    assert.equal(c.calls.at(-1)?.name, "logout");
  }
});

test("recovery requests respect provider limits and never expose account existence or raw messages", async () => {
  for (const error of [{ status: 429 }, { code: "user_not_found", message: "private-account" }]) {
    const value = { auth: { resetPasswordForEmail: async () => ({ error }) } } as unknown as Client;
    const result = await requestPasswordRecovery(value, email);
    assert.ok(result.error); assert.doesNotMatch(result.error, /private-account|user_not_found/);
    if (error.status === 429) assert.match(result.error, /Espera/);
  }
});
