import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRegistration, registrationError } from "./registration.ts";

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
