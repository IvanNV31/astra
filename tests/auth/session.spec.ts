import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Local Auth tests only");
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const accounts = {
  a: { id: process.env.ASTRA_AUTH_A_ID!, email: process.env.ASTRA_AUTH_A_EMAIL!, password: process.env.ASTRA_AUTH_A_PASSWORD!, heading: "Hola, Ana." },
  b: { id: process.env.ASTRA_AUTH_B_ID!, email: process.env.ASTRA_AUTH_B_EMAIL!, password: process.env.ASTRA_AUTH_B_PASSWORD!, heading: "Hola, Bruno." },
};
async function login(page: Page, who: "a" | "b" = "a") {
  await page.getByLabel("Correo", { exact: true }).fill(accounts[who].email);
  await page.getByLabel("Contraseña", { exact: true }).fill(accounts[who].password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: accounts[who].heading, exact: true })).toBeVisible();
}
async function logout(page: Page) {
  await page.getByRole("button", { name: "Abrir configuración", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
  await page.screenshot({ path: `docs/qa/ast-004-login-${test.info().project.name}.png`, fullPage: true });
}
async function privateKeys(page: Page) {
  return page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("astra-account-preview-v1:") || key.startsWith("astra-auth:")));
}

test("private destinations have no anonymous bypass or private initial HTML", async ({ page }) => {
  const response = await page.goto("/#perfil");
  expect(await response!.text()).not.toContain("Mi radar");
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Explorar sin completar el formulario" })).toHaveCount(0);
  await expect(page.locator(".sidebar")).toHaveCount(0);
  await page.goto("/#listas");
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
});

test("invalid credentials show a Spanish error and password is not retained", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Correo", { exact: true }).fill(accounts.a.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("Incorrect-test-password!");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "El correo o la contraseña" })).toBeVisible();
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveValue("");
  await expect(page.locator(".sidebar")).toHaveCount(0);
});

test("real sign-in restores on reload, stores no password and signs out across tabs", async ({ page, context }) => {
  await page.goto("/"); await login(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `docs/qa/ast-004-session-${test.info().project.name}.png`, fullPage: true });
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).not.toContain(accounts.a.password);
  expect(stored).not.toContain('"password"');
  await page.reload();
  await expect(page.getByRole("heading", { name: accounts.a.heading })).toBeVisible();
  const second = await context.newPage(); await second.goto("/");
  await expect(second.getByRole("heading", { name: accounts.a.heading })).toBeVisible();
  await logout(page);
  await expect(second.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
  expect(await privateKeys(page)).toEqual([]);
  await page.goBack();
  await page.goto("/#perfil");
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
  await second.close();
});

test("submitting shows progress while a delayed request still reaches real Auth", async ({ page }) => {
  // Delay dispatch, never replace the provider response.
  await page.route(url => url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password", async route => {
    await new Promise(resolve => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.goto("/");
  await page.getByLabel("Correo", { exact: true }).fill(accounts.a.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(accounts.a.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("button", { name: /Entrando/ })).toBeDisabled();
  await expect(page.getByLabel("Contraseña", { exact: true })).toBeDisabled();
  await expect(page.getByRole("heading", { name: accounts.a.heading })).toBeVisible();
});

test("switching accounts never transfers a private preview or open dialog", async ({ page }) => {
  await page.goto("/"); await login(page);
  await page.getByRole("button", { name: /^Mis listas/ }).first().click();
  await page.getByRole("button", { name: "Nueva lista", exact: true }).click();
  await page.getByLabel("Nombre de la lista", { exact: true }).fill("Privada de Ana QA");
  await page.getByRole("button", { name: "Crear lista", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Privada de Ana QA", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Privada de Ana QA", exact: true })).toBeVisible();
  await logout(page); await login(page, "b");
  await page.getByRole("button", { name: /^Mis listas/ }).first().click();
  await expect(page.getByText("Privada de Ana QA", { exact: true })).toHaveCount(0);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect((await privateKeys(page)).some(key => key.includes(accounts.a.id))).toBe(false);
});

test("offline sign-out clears local access and offline sign-in reports a recoverable error", async ({ page, context }) => {
  await page.goto("/"); await login(page);
  await context.setOffline(true); await logout(page);
  expect(await privateKeys(page)).toEqual([]);
  await page.getByLabel("Correo", { exact: true }).fill(accounts.a.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(accounts.a.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /conexión|conectar/ })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeEnabled();
  await login(page);
});

test("revoked refresh tokens return an expired session to the access form", async ({ page }) => {
  await page.clock.install();
  await page.goto("/"); await login(page);
  const token = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.startsWith("astra-auth:"))!;
    return JSON.parse(localStorage.getItem(key)!).access_token as string;
  });
  const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await admin.auth.admin.signOut(token, "global");
  expect(error).toBeNull();
  await page.clock.fastForward(2 * 60 * 60 * 1000);
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
  expect(await privateKeys(page)).toEqual([]);
});

test("actual access tokens authorize only their own data through PostgREST", async () => {
  const anon = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonymous = await anon.from("profiles").select("id");
  expect(anonymous.error?.code).toBe("42501");
  const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signedIn = await client.auth.signInWithPassword({ email: accounts.a.email, password: accounts.a.password });
  expect(signedIn.error).toBeNull();
  const profile = await client.from("profiles").select("id");
  expect(profile.error).toBeNull(); expect(profile.data).toEqual([{ id: accounts.a.id }]);
  const foreign = await client.from("profiles").update({ display_name: "Forbidden" }).eq("id", accounts.b.id).select("id");
  expect(foreign.error).toBeNull(); expect(foreign.data).toEqual([]);
  await client.auth.signOut({ scope: "local" });
});
