import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { confirmationMessage } from "./quality-fixtures";
import { fillSignIn, greeting, logout } from "./helpers";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const mailpit = process.env.ASTRA_MAILPIT_URL!;
if (![url, mailpit].every(value => ["localhost", "127.0.0.1"].includes(new URL(value).hostname))) throw new Error("Local recovery tests only");
const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const oldPassword = "Old-Recovery-Password-123!";
const newPassword = "New-Recovery-Password-456!";
async function seed() {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const email = process.env.ASTRA_SIGNUP_PREFIX + suffix + "@example.test";
  const created = await admin.auth.admin.createUser({ email, password: oldPassword, email_confirm: true,
    user_metadata: { username: "recover_" + suffix, display_name: "Recovery QA" } });
  expect(created.error).toBeNull();
  return email;
}
test("forgot password → real recovery email → new password → login, with no persisted recovery session", async ({ page }) => {
  const email = await seed();
  await page.goto("/#login");
  await page.getByRole("button", { name: "Olvidé mi contraseña", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recuperar contraseña", exact: true })).toBeFocused();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Enviar código de recuperación", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Si existe una cuenta");
  const message = await confirmationMessage(mailpit, email);
  expect(message.text).toContain("Recupera tu contraseña");
  const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(audit.violations).toEqual([]);
  await expect(page.getByRole("button", { name: /^Reenviar código en/ })).toBeDisabled();
  await page.getByLabel("Código de recuperación", { exact: true }).fill(message.code);
  await page.getByLabel("Nueva contraseña", { exact: true }).fill(newPassword);
  await page.getByLabel("Repite la nueva contraseña", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Guardar nueva contraseña", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Contraseña actualizada");
  await expect(page.getByRole("navigation", { name: "Navegación principal", exact: true })).toHaveCount(0);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toContain(newPassword); expect(stored).not.toContain(message.code);
  expect(stored).not.toContain("access_token");
  await page.getByRole("button", { name: "Volver a iniciar sesión", exact: true }).click();
  await fillSignIn(page, email, oldPassword);
  await expect(page.getByRole("form", { name: "Iniciar sesión", exact: true }).getByRole("alert")).toContainText("no son correctos");
  await fillSignIn(page, email, newPassword);
  await expect(page.getByRole("heading", { name: greeting("Recovery") })).toBeVisible();
  await logout(page);
  // A consumed recovery token cannot create another recovery session or change the password.
  const isolated = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  expect((await isolated.auth.verifyOtp({ email, token: message.code, type: "recovery" })).error).not.toBeNull();
});
test("wrong code and network failure preserve account identity and never open private data", async ({ page, context }) => {
  const email = await seed();
  await page.goto("/#recuperar-contrasena");
  await expect(page.getByRole("heading", { name: "Recuperar contraseña", exact: true })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Enviar código de recuperación", exact: true }).click();
  await expect(page.getByRole("form", { name: "Recuperar contraseña", exact: true }).getByRole("alert")).toContainText(/conectar|conexión/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email);
  await context.setOffline(false);
  await page.getByRole("button", { name: "Enviar código de recuperación", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Si existe una cuenta");
  const message = await confirmationMessage(mailpit, email);
  const wrong = (message.code[0] === "0" ? "1" : "0") + message.code.slice(1);
  await page.getByLabel("Código de recuperación", { exact: true }).fill(wrong);
  await page.getByLabel("Nueva contraseña", { exact: true }).fill(newPassword);
  await page.getByLabel("Repite la nueva contraseña", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Guardar nueva contraseña", exact: true }).click();
  await expect(page.getByRole("form", { name: "Recuperar contraseña", exact: true }).getByRole("alert")).toContainText("no es válido o ha caducado");
  await expect(page.getByLabel("Código de recuperación", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Nueva contraseña", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email);
  await expect(page.locator(".sidebar")).toHaveCount(0);
  const check = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  expect((await check.auth.signInWithPassword({ email, password: oldPassword })).error).toBeNull();
  await check.auth.signOut({ scope: "local" });
});
test("recovery form has usable labels, keyboard focus and contrast", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const hour of [9, 18, 23]) {
    await page.clock.setFixedTime(new Date(2026, 11, 13, hour, 30));
    await page.goto("/#recuperar-contrasena"); await page.reload();
    await expect(page.getByRole("heading", { name: "Recuperar contraseña", exact: true })).toBeFocused();
    await expect(page.locator("main")).toHaveAttribute("data-sky-ready", "true");
    const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(audit.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.screenshot({ path: test.info().outputPath("password-recovery.png"), fullPage: true });
});
