import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRegistration, registrationError, confirmRegistration, confirmationError, normalizeConfirmationCode, resendConfirmation } from "./registration.ts";

const valid = { email: "qa@example.test", password: "password123!", username: "qa_user", name: "Iván" };
test("registration validates the database handle/name limits and password without trimming it", () => {
  assert.equal(validateRegistration(valid), null);
  for (const username of ["ab", "a".repeat(21), "Bad Name", "ábc", "bad!", "Upper"])
    assert.match(validateRegistration({ ...valid, username })!, /@usuario/);
  for (const name of ["  ", "a".repeat(41)]) assert.match(validateRegistration({ ...valid, name })!, /nombre/);
  for (const password of ["short", "a".repeat(129)]) assert.match(validateRegistration({ ...valid, password })!, /contraseña/);
  assert.equal(validateRegistration({ ...valid, password: " space! " }), null);
  assert.match(validateRegistration({ ...valid, email: "bad@" })!, /correo/);
});
test("registration errors do not disclose SQL details and distinguish actionable failures", () => {
  assert.match(registrationError({ status: 429 }), /Espera/);
  assert.match(registrationError({ code: "weak_password" }), /contraseña/);
  assert.match(registrationError({ code: "signup_disabled" }), /desactivado/);
  assert.match(registrationError({ code: "email_exists" }), /iniciar sesión/);
  assert.match(registrationError({ code: "email_address_not_authorized" }), /enviar la confirmación/);
  assert.match(registrationError({ status: 500 }), /No pudimos/);
});

type ConfirmationClient = Parameters<typeof confirmRegistration>[0];
function confirmationClient(verify: (input: unknown) => Promise<unknown>, resend: (input: unknown) => Promise<unknown> = async () => ({ error: null })) {
  return { auth: { verifyOtp: verify, resend } } as unknown as ConfirmationClient;
}
test("confirmation validates eight digits, preserves zeroes and never sends invalid inputs", async () => {
  let calls = 0;
  const client = confirmationClient(async input => {
    calls++; assert.deepEqual(input, { email: valid.email, token: "00123456", type: "email" });
    return { data: { session: {} }, error: null };
  });
  for (const code of ["123456", "123456789", "abcdefgh", ""])
    assert.match((await confirmRegistration(client, valid.email, code)).error!, /8 dígitos/);
  assert.match((await confirmRegistration(client, "bad@", "00123456")).error!, /correo válido/);
  assert.equal(calls, 0);
  assert.equal(normalizeConfirmationCode("0012 3456"), "00123456");
  assert.equal((await confirmRegistration(client, " " + valid.email + " ", "0012-3456")).error, null);
  assert.equal(calls, 1);
});
test("confirmation fails closed on expired/reused code, rate limit, missing session and transport failure", async () => {
  const expired = confirmationClient(async () => ({ data: { session: null }, error: { code: "otp_expired", message: "private-provider-detail" } }));
  assert.match((await confirmRegistration(expired, valid.email, "12345678")).error!, /caducado/);
  assert.doesNotMatch(confirmationError({ status: 403 }), /private-provider/);
  assert.match(confirmationError({ status: 429 }), /Espera/);
  const empty = confirmationClient(async () => ({ data: { session: null }, error: null }));
  assert.match((await confirmRegistration(empty, valid.email, "12345678")).error!, /No se pudo/);
  const failed = confirmationClient(async () => { throw new Error("private-provider-detail"); });
  assert.match((await confirmRegistration(failed, valid.email, "12345678")).error!, /conectar/);
});
test("resend requests only signup confirmation and keeps unknown account/provider details private", async () => {
  let calls = 0;
  const client = confirmationClient(async () => ({}), async input => {
    calls++; assert.deepEqual(input, { type: "signup", email: valid.email }); return { error: null };
  });
  assert.match((await resendConfirmation(client, "bad@")).error!, /correo válido/);
  assert.equal(calls, 0);
  assert.equal((await resendConfirmation(client, " " + valid.email + " ")).error, null);
  const failed = confirmationClient(async () => ({}), async () => ({ error: { code: "user_not_found", message: "private-provider-detail" } }));
  const message = (await resendConfirmation(failed, valid.email)).error!;
  assert.match(message, /No pudimos solicitar/); assert.doesNotMatch(message, /user_not_found|private-provider/);
});
