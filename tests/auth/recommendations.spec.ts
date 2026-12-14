import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { CatalogTitle, CatalogRegistration } from "../../supabase/functions/_shared/catalog-contract";
import { fillSignIn, logout, navigate, tabBar } from "./helpers";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Local fixtures only");
const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const fixtures: { item: CatalogTitle; registration: CatalogRegistration }[] = [];
test.beforeAll(async () => {
  const base = 1600000000 + Math.floor(Math.random() * 100000000);
  for (let i = 0; i < 5; i++) {
    const item: CatalogTitle = { provider: "tmdb", mediaType: "movie", externalId: String(base + i), name: `Recomendación QA ${i}`,
      originalName: null, overview: "Sinopsis local para validar recomendaciones.", posterUrl: null, backdropUrl: null, releaseDate: null, year: 2026, genres: ["Drama"], providerScore: null,
      providerVoteCount: null, status: null, episodeCount: null, seasonCount: null, runtimeMinutes: 100, seasons: [], sourceUrl: `https://www.themoviedb.org/movie/${base + i}` };
    const registered = await admin.rpc("register_catalog_title", { p_item: item }); expect(registered.error).toBeNull();
    fixtures.push({ item, registration: registered.data });
  }
});
test.beforeEach(async () => {
  for (const table of ["ratings", "collection_states", "favorites"]) expect((await admin.from(table).delete().in("title_id", fixtures.map(row => row.registration.id))).error).toBeNull();
});
test.afterAll(async () => { expect((await admin.from("titles").delete().in("id", fixtures.map(row => row.registration.id))).error).toBeNull(); });
async function seed() {
  const rows = fixtures.slice(0, 3).map((row, i) => ({ user_id: process.env.ASTRA_AUTH_A_ID!, title_id: row.registration.id, season_id: null, score: 3 + i }));
  expect((await admin.from("ratings").insert(rows)).error).toBeNull();
}
async function login(page: Page, account = "A") {
  await page.goto("/#login");
  await fillSignIn(page, process.env[`ASTRA_AUTH_${account}_EMAIL`]!, process.env[`ASTRA_AUTH_${account}_PASSWORD`]!);
  await expect(tabBar(page)).toBeVisible();
  await navigate(page, "Descubrir");
  await page.getByRole("button", { name: "Recomendaciones", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recomendaciones", exact: true })).toBeVisible();
}
function payload(index = 3) {
  return { data: { status: "ready", mode: "ai", items: [{ item: fixtures[index].item, explanation: "Comparte el drama de las historias que más te gustaron.", basedOn: [{ name: fixtures[2].item.name, score: 5 }] }] } };
}
test("personal recommendations explain real references, open details, save, regenerate and isolate accounts", async ({ page }) => {
  await seed();
  const calls: number[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/functions/v1/recommendations", async route => {
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    const body = route.request().postDataJSON(); expect(Object.keys(body)).toEqual(["selection"]); calls.push(body.selection);
    if (calls.length === 3) await gate;
    await route.fulfill({ json: payload(calls.length === 1 ? 3 : 4) }).catch(() => { /* An obsolete account request is aborted. */ });
  });
  await page.route("**/functions/v1/catalog", async route => {
    const request = route.request().postDataJSON();
    const match = fixtures.find(row => row.item.externalId === request.id)!;
    await route.fulfill({ json: { data: { action: "detail", ...match }, meta: { provider: "tmdb", language: "es-ES", cache: "hit", expiresAt: "2026-12-10T00:00:00Z" } } });
  });
  await login(page);
  expect(calls).toEqual([]);
  await page.getByRole("button", { name: "Generar recomendaciones", exact: true }).click();
  await expect(page.getByText("Comparte el drama de las historias que más te gustaron.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Basada en «Recomendación QA 2» \(5\/5\)/)).toBeVisible();
  const open = page.getByRole("button", { name: "Ver información de Recomendación QA 3", exact: true });
  await open.focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Recomendación QA 3", exact: true })).toBeVisible();
  await page.keyboard.press("Escape"); await expect(open).toBeFocused();
  await page.getByRole("button", { name: "Añadir a Por ver: Recomendación QA 3", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quitar de Por ver: Recomendación QA 3", exact: true })).toHaveAttribute("aria-pressed", "true");
  const saved = await admin.from("collection_states").select("in_watchlist").eq("user_id", process.env.ASTRA_AUTH_A_ID!).eq("title_id", fixtures[3].registration.id);
  expect(saved.data).toEqual([{ in_watchlist: true }]);
  await page.screenshot({ path: test.info().outputPath("recommendations.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Otra selección", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ver información de Recomendación QA 4", exact: true })).toBeVisible(); expect(calls).toEqual([1, 2]);
  await page.getByRole("button", { name: "Otra selección", exact: true }).click();
  await expect.poll(() => calls.length).toBe(3);
  await logout(page); await login(page, "B"); release();
  await expect(page.getByRole("heading", { name: "Aún faltan notas", exact: true })).toBeVisible();
  await expect(page.getByText("Comparte el drama de las historias que más te gustaron.")).toHaveCount(0);
  expect(calls).toEqual([1, 2, 3]);
});
test("timeout, unavailable, invalid results, quota and empty states offer explicit recovery", async ({ page }) => {
  await seed(); let mode = "llm_timeout";
  await page.route("**/functions/v1/recommendations", async route => {
    if (mode === "empty") return route.fulfill({ json: { data: { status: "empty", items: [] } } });
    if (mode === "invalid") return route.fulfill({ json: { data: { status: "ready", mode: "ai", items: [{}] } } });
    return route.fulfill({ status: mode === "request_rate_limited" ? 429 : 503,
      json: { error: { code: mode, message: "private diagnostic must not be shown", retryAfter: mode === "request_rate_limited" ? 2 : 0 } } });
  });
  await login(page); await page.getByRole("button", { name: "Generar recomendaciones", exact: true }).click();
  await expect(page.getByRole("region", { name: "Recomendaciones", exact: true }).getByRole("alert")).toContainText("tardaron demasiado");
  for (const [next, text] of [["llm_not_configured", "no están disponibles"], ["invalid", "validar"], ["request_rate_limited", "muchas recomendaciones"]]) {
    mode = next; await page.getByRole("button", { name: "Reintentar recomendaciones", exact: true }).click();
    await expect(page.getByRole("region", { name: "Recomendaciones", exact: true }).getByRole("alert")).toContainText(text);
  }
  await expect(page.getByRole("button", { name: /Reintentar en/ })).toBeDisabled();
  await expect(page.getByText("private diagnostic must not be shown")).toHaveCount(0);
  mode = "empty"; await page.getByRole("button", { name: "Reintentar recomendaciones", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sin candidatos nuevos en esta selección", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Otra selección", exact: true })).toBeEnabled();
});
test("exhausted free quota switches to normal recommendations with details, saving and another selection", async ({ page }) => {
  await seed(); let calls = 0;
  await page.route("**/functions/v1/recommendations", async route => {
    calls++;
    const response = payload(calls === 1 ? 3 : 4);
    response.data.mode = "basic";
    response.data.items[0].explanation = "Selección normal por afinidad de tipo y género con tu historial.";
    await route.fulfill({ json: { data: { ...response.data, fallbackReason: "quota_exhausted" } } });
  });
  await page.route("**/functions/v1/catalog", async route => {
    const request = route.request().postDataJSON();
    const match = fixtures.find(row => row.item.externalId === request.id)!;
    await route.fulfill({ json: { data: { action: "detail", ...match }, meta: { provider: "tmdb", language: "es-ES", cache: "hit", expiresAt: "2026-12-10T00:00:00Z" } } });
  });
  await login(page); await page.getByRole("button", { name: "Generar recomendaciones", exact: true }).click();
  const section = page.getByRole("region", { name: "Recomendaciones", exact: true });
  await expect(section.getByText("Se agotó la cuota gratuita de IA. Mostramos recomendaciones normales, sin IA.", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Recomendaciones normales", exact: true })).toBeVisible();
  await expect(section.getByText("Las explicaciones de IA pueden contener errores.")).toHaveCount(0);
  const open = section.getByRole("button", { name: "Ver información de Recomendación QA 3", exact: true });
  await open.focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Recomendación QA 3", exact: true })).toBeVisible();
  await page.keyboard.press("Escape"); await expect(open).toBeFocused();
  await section.getByRole("button", { name: "Añadir a Por ver: Recomendación QA 3", exact: true }).click();
  await expect(section.getByRole("button", { name: "Quitar de Por ver: Recomendación QA 3", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: test.info().outputPath("recommendations-basic.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await section.getByRole("button", { name: "Otra selección", exact: true }).click();
  await expect(section.getByRole("button", { name: "Ver información de Recomendación QA 4", exact: true })).toBeVisible();
  expect(calls).toBe(2);
});
