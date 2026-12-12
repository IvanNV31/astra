import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { greeting, logout } from "./helpers";
import { confirmationMessage } from "./quality-fixtures";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const mailpit = process.env.ASTRA_MAILPIT_URL!;
if (![url, mailpit].every(value => ["localhost", "127.0.0.1"].includes(new URL(value).hostname))) throw new Error("Local signup tests only");
const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const password = "Local-Signup-Password-123!";
function fixture() {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  return { email: `${process.env.ASTRA_SIGNUP_PREFIX}${suffix}@example.test`, username: `new_${suffix}` };
}
async function fill(page: Page, input: ReturnType<typeof fixture>) {
  await page.goto("/#registro");
  await expect(page.getByRole("heading", { name: "Crear cuenta", exact: true })).toBeVisible();
  await page.getByLabel("Nombre", { exact: true }).fill("Registro QA");
  await page.getByLabel("Nombre de usuario", { exact: true }).fill(input.username);
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
}
async function userByEmail(email: string) {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  expect(error).toBeNull();
  return data.users.find(user => user.email === email);
}

test("register → actual email confirmation → session → database profile", async ({ page }) => {
  await page.route(request => request.pathname === "/auth/v1/signup", async route => {
    await new Promise(resolve => setTimeout(resolve, 500)); await route.continue();
  });
  const input = fixture(); await fill(page, { ...input, username: input.username.toUpperCase() });
  await page.screenshot({ path: test.info().outputPath("registration.png"), fullPage: true });
  await page.getByLabel("Contraseña", { exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Creando cuenta…" })).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Confirma tu correo" })).toBeVisible();
  await expect(page.locator(".sidebar")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(password);
  const user = await userByEmail(input.email);
  expect(user?.email_confirmed_at).toBeFalsy();
  const profile = await admin.from("profiles").select("id,username,display_name").eq("id", user!.id).single();
  expect(profile.error).toBeNull();
  expect(profile.data).toEqual({ id: user!.id, username: input.username, display_name: "Registro QA" });
  await page.screenshot({ path: test.info().outputPath("confirmation.png"), fullPage: true });
  // Prove UI identity comes from profiles, not stale user_metadata in the JWT.
  expect((await admin.from("profiles").update({ display_name: "Perfil real QA" }).eq("id", user!.id)).error).toBeNull();
  const email = await confirmationMessage(mailpit, input.email);
  await page.getByLabel("Código de confirmación", { exact: true }).fill(email.code);
  await page.getByRole("button", { name: "Confirmar correo", exact: true }).click();
  await expect(page.getByRole("heading", { name: greeting("Perfil") })).toBeVisible();
  await expect.poll(() => page.url()).not.toContain("access_token");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(email.code);
  await page.goto("/#perfil");
  await expect(page.getByRole("heading", { name: "Perfil real QA", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Mi perfil" }).getByText(`@${input.username}`, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Perfil real QA", exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("profile.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await logout(page);
  await page.goto("/#confirmar-correo");
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Código de confirmación", { exact: true }).fill(email.code);
  await page.getByRole("button", { name: "Confirmar correo", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /no es válido|caducado/ })).toBeVisible();
  expect(page.url()).not.toContain("access_token");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(email.code);
  await expect(page.locator(".sidebar")).toHaveCount(0);
});

test("occupied username and invalid fields cannot leave orphan accounts", async ({ page }) => {
  const existing = await admin.from("profiles").select("username").eq("id", process.env.ASTRA_AUTH_A_ID!).single();
  expect(existing.error).toBeNull();
  const input = { ...fixture(), username: existing.data!.username };
  await fill(page, input);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "@usuario ya está ocupado" })).toBeVisible();
  expect(await userByEmail(input.email)).toBeUndefined();
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveValue("");
  // Bypassing the browser still cannot bypass the database's transaction and unique constraint.
  const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const duplicate = await client.auth.signUp({ email: input.email, password, options: { data: { username: input.username } } });
  expect(duplicate.error).not.toBeNull(); expect(await userByEmail(input.email)).toBeUndefined();
  const invalid = await client.auth.signUp({ email: input.email, password, options: { data: { username: "bad!" } } });
  expect(invalid.error).not.toBeNull(); expect(await userByEmail(input.email)).toBeUndefined();
  await page.getByLabel("Nombre de usuario", { exact: true }).fill("bad!");
  await page.getByLabel("Contraseña", { exact: true }).fill("short");
  expect(await page.locator("form").evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(false);
});

test("signup connection failure preserves entered identity, clears password, and permits retry", async ({ page, context }) => {
  const input = fixture(); await fill(page, input);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /comprobar|conectar/ })).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(input.email);
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveValue("");
  await context.setOffline(false);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Confirma tu correo" })).toBeVisible();
});

test("concurrent signups have one winner and no orphan Auth user", async () => {
  const first = fixture(), second = { ...fixture(), username: first.username };
  const results = await Promise.all([first, second].map(input => {
    const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
    return client.auth.signUp({ email: input.email, password, options: { data: { username: input.username } } });
  }));
  expect(results.filter(result => !result.error)).toHaveLength(1);
  expect(results.filter(result => result.error)).toHaveLength(1);
  const users = await Promise.all([first.email, second.email].map(userByEmail));
  expect(users.filter(Boolean)).toHaveLength(1);
  const profiles = await admin.from("profiles").select("id").eq("username", first.username);
  expect(profiles.error).toBeNull(); expect(profiles.data).toEqual([{ id: users.find(Boolean)!.id }]);
});

test("existing email reports the provider conflict and creates no extra profile", async ({ page }) => {
  const input = { ...fixture(), email: process.env.ASTRA_AUTH_A_EMAIL! };
  await fill(page, input);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No se pudo registrar este correo" })).toBeVisible();
  await expect(page.locator(".sidebar")).toHaveCount(0);
  const profile = await admin.from("profiles").select("id").eq("username", input.username);
  expect(profile.error).toBeNull(); expect(profile.data).toEqual([]);
  expect((await userByEmail(input.email))?.id).toBe(process.env.ASTRA_AUTH_A_ID);
});

test("a confirmation code works in an independent browser without opening an email link", async ({ page, browser, baseURL }) => {
  const input = fixture(); await fill(page, input);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Confirma tu correo", exact: true })).toBeVisible();
  const email = await confirmationMessage(mailpit, input.email);
  const other = await browser.newContext({ baseURL, serviceWorkers: "block" });
  try {
    const device = await other.newPage();
    await device.goto("/#login");
    await device.getByRole("button", { name: "Tengo un código de confirmación", exact: true }).click();
    await expect(device.getByRole("heading", { name: "Confirma tu correo", exact: true })).toBeVisible();
    await device.getByLabel("Email", { exact: true }).fill(input.email);
    await device.getByLabel("Código de confirmación", { exact: true }).fill(email.code);
    await device.getByRole("button", { name: "Confirmar correo", exact: true }).click();
    await expect(device.getByRole("heading", { name: greeting("Registro") })).toBeVisible();
    await expect(page.locator(".sidebar")).toHaveCount(0);
    expect((await userByEmail(input.email))?.email_confirmed_at).toBeTruthy();
  } finally { await other.close(); }
});
test("wrong code stays outside the app and a throttled resend produces a usable real email", async ({ page }) => {
  await page.clock.install();
  const input = fixture(); await fill(page, input);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Confirma tu correo", exact: true })).toBeVisible();
  const first = await confirmationMessage(mailpit, input.email);
  const wrong = (first.code[0] === "0" ? "1" : "0") + first.code.slice(1);
  await page.getByLabel("Código de confirmación", { exact: true }).fill(wrong);
  await page.getByRole("button", { name: "Confirmar correo", exact: true }).click();
  await expect(page.getByRole("form", { name: "Confirma tu correo", exact: true }).getByRole("alert")).toContainText("no es válido o ha caducado");
  await expect(page.getByLabel("Código de confirmación", { exact: true })).toHaveValue("");
  await expect(page.locator(".sidebar")).toHaveCount(0);
  expect((await userByEmail(input.email))?.email_confirmed_at).toBeFalsy();
  await expect(page.getByRole("button", { name: /^Reenviar código en/ })).toBeDisabled();
  await page.clock.fastForward(61000);
  // Auth's local mail throttle uses server time, independent of the browser clock.
  await new Promise(resolve => setTimeout(resolve, 1100));
  await page.getByRole("button", { name: "Reenviar código", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("recibirás un código");
  const next = await confirmationMessage(mailpit, input.email, first.id);
  await page.getByLabel("Código de confirmación", { exact: true }).fill(next.code);
  await page.getByRole("button", { name: "Confirmar correo", exact: true }).click();
  await expect(page.getByRole("heading", { name: greeting("Registro") })).toBeVisible();
});
test("confirmation network failure clears the code and a retry uses the still-valid real code", async ({ page, context }) => {
  const input = fixture(); await fill(page, input);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Confirma tu correo", exact: true })).toBeVisible();
  const email = await confirmationMessage(mailpit, input.email);
  await page.getByLabel("Código de confirmación", { exact: true }).fill(email.code);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Confirmar correo", exact: true }).click();
  await expect(page.getByRole("form", { name: "Confirma tu correo", exact: true }).getByRole("alert")).toContainText(/conectar|conexión/);
  await expect(page.getByLabel("Código de confirmación", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(input.email);
  await expect(page.locator(".sidebar")).toHaveCount(0);
  await context.setOffline(false);
  await page.getByLabel("Código de confirmación", { exact: true }).fill(email.code);
  await page.getByRole("button", { name: "Confirmar correo", exact: true }).click();
  await expect(page.getByRole("heading", { name: greeting("Registro") })).toBeVisible();
});
