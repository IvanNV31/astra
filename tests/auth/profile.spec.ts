import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Local profile tests only");
const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const account = { id: process.env.ASTRA_AUTH_C_ID!, email: process.env.ASTRA_AUTH_C_EMAIL!, password: process.env.ASTRA_AUTH_C_PASSWORD! };
async function signIn(page: Page) {
  await page.goto("/#perfil");
  await page.getByLabel("Correo", { exact: true }).fill(account.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}
async function capture(page: Page, name: string) {
  const device = test.info().project.name === "desktop" ? "escritorio" : "movil";
  await page.screenshot({ path: process.env.ASTRA_CAPTURE_PROFILE_EVIDENCE === "1"
    ? `evidencias/03-perfil-minimo/${device}/${name}.png` : test.info().outputPath(`${name}.png`), fullPage: device === "escritorio" });
}
async function originalProfile() {
  const result = await admin.from("profiles").select("id,username,display_name").eq("id", account.id).single();
  expect(result.error).toBeNull(); return result.data!;
}

test("a new profile shows real identity and initials, settings, themes and keyboard logout", async ({ page }) => {
  const profile = await originalProfile();
  const rows = await admin.from("ratings").select("id").eq("user_id", account.id);
  expect(rows.error).toBeNull(); expect(rows.data).toEqual([]);
  await signIn(page);
  const region = page.getByRole("region", { name: "Mi perfil" });
  await expect(region.getByRole("heading", { name: profile.display_name, exact: true })).toBeVisible();
  await expect(region.getByLabel(`Iniciales de ${profile.display_name}`, { exact: true })).toHaveText("ÁN");
  await expect(region.getByText(`@${profile.username}`, { exact: true })).toBeVisible();
  await expect(region.getByRole("heading", { name: "Tu perfil está listo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Actividad reciente|Mis favoritas|Mi radar/ })).toHaveCount(0);
  await expect(page.locator(".profile-stats, .profile-favorites, .activity-item, .right-panel, .nav-count")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await capture(page, "01-perfil-claro");
  if (test.info().project.name === "mobile") {
    await region.getByRole("button", { name: "Cerrar sesión", exact: true }).click({ trial: true });
    await capture(page, "05-acciones-claro");
  }
  await region.getByRole("button", { name: "Configuración", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Configuración", exact: true })).toBeFocused();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(profile.display_name);
  await expect(page.getByLabel("Usuario", { exact: true })).toHaveValue(profile.username);
  await page.getByRole("button", { name: "Oscuro", exact: true }).click();
  await expect(page.getByRole("button", { name: "Oscuro", exact: true })).toHaveAttribute("aria-pressed", "true");
  await capture(page, "02-configuracion-oscuro");
  await page.getByRole("button", { name: "Volver al perfil", exact: true }).click();
  await expect(region.getByRole("heading", { name: profile.display_name, exact: true })).toBeFocused();
  await expect(page.locator(".astra")).toHaveAttribute("data-theme", "dark");
  await capture(page, "03-perfil-oscuro");
  await page.reload();
  await expect(region.getByRole("heading", { name: profile.display_name, exact: true })).toBeVisible();
  await expect(page.locator(".astra")).toHaveAttribute("data-theme", "dark");
  await region.getByRole("button", { name: "Cerrar sesión", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeFocused();
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("astra-auth:") || key.startsWith("astra-account-preview-v1:")))).toEqual([]);
  await page.goto("/#perfil");
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
});

test("a missing real profile supports repair/retry and logout without unlocking private screens", async ({ page }) => {
  const profile = await originalProfile();
  try {
    expect((await admin.from("profiles").delete().eq("id", account.id)).error).toBeNull();
    await signIn(page);
    await expect(page.getByRole("heading", { name: "No pudimos abrir tu perfil" })).toBeFocused();
    await expect(page.getByRole("alert").filter({ hasText: "No encontramos tu perfil" })).toBeVisible();
    await expect(page.locator(".sidebar, .account-profile")).toHaveCount(0);
    await capture(page, "04-perfil-ausente");
    expect((await admin.from("profiles").insert(profile)).error).toBeNull();
    await page.getByRole("button", { name: "Reintentar perfil", exact: true }).click();
    await expect(page.getByRole("heading", { name: profile.display_name, exact: true })).toBeVisible();
    expect((await admin.from("profiles").delete().eq("id", account.id)).error).toBeNull();
    await page.reload();
    await expect(page.getByRole("alert").filter({ hasText: "No encontramos tu perfil" })).toBeVisible();
    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeFocused();
  } finally { expect((await admin.from("profiles").upsert(profile)).error).toBeNull(); }
});

test("a profile transport failure can retry against the real provider", async ({ page }) => {
  let disconnected = true;
  await page.route(request => request.pathname === "/rest/v1/profiles", async route => {
    if (disconnected) await route.abort("failed"); else await route.continue();
  });
  await signIn(page);
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos cargar tu perfil" })).toBeVisible();
  await expect(page.locator(".sidebar, .account-profile")).toHaveCount(0);
  disconnected = false;
  await page.getByRole("button", { name: "Reintentar perfil", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ángela Núñez", exact: true })).toBeVisible();
});

test("database identity wins over stale metadata and maximum-length names fit a small mobile screen", async ({ page }) => {
  const original = await originalProfile();
  const name = "𠮷".repeat(40), username = "q".repeat(20);
  try {
    expect((await admin.from("profiles").update({ display_name: name, username }).eq("id", account.id)).error).toBeNull();
    await page.setViewportSize({ width: 320, height: 740 });
    await signIn(page);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Mi perfil" }).getByText(`@${username}`, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    expect((await admin.from("profiles").update({ display_name: original.display_name, username: original.username }).eq("id", account.id)).error).toBeNull();
  }
});
