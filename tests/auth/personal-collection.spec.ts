import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { CatalogRegistration, CatalogTitle } from "../../supabase/functions/_shared/catalog-contract";
import { expectWatchlist, fillSignIn, greeting, logout, navigate, pickStars, watchlistControl } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Personal collection fixtures require local Supabase");
const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const fixtures: { item: CatalogTitle; registration: CatalogRegistration }[] = [];
const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
const upcoming = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, "0")}-${String(soon.getDate()).padStart(2, "0")}`;
test.beforeAll(async () => {
  const external = 1000000000 + Math.floor(Math.random() * 500000000);
  for (const [index, mediaType] of (["movie", "series", "anime"] as const).entries()) {
    const item: CatalogTitle = { provider: mediaType === "anime" ? "anilist" : "tmdb", externalId: String(external + index), mediaType, name: ["Árbol de prueba", "Serie de prueba", "Anime de prueba"][index],
      format: mediaType === "anime" ? "TV" : null, originalName: null, overview: "Sinopsis de proveedor de prueba.", posterUrl: null, backdropUrl: null, releaseDate: mediaType === "series" ? upcoming : "2025-01-01", year: 2025 - index, genres: ["Drama"], providerScore: null, providerVoteCount: null, status: null, episodeCount: 12, seasonCount: mediaType === "series" ? 2 : null, runtimeMinutes: 24,
      seasons: mediaType === "series" ? [{ externalId: String(external + 10), number: 1, name: "Temporada 1", episodeCount: 8 }, { externalId: String(external + 11), number: 2, name: "Temporada 2", episodeCount: null }] : [], sourceUrl: "https://www.themoviedb.org/movie/1" };
    const result = await admin.rpc("register_catalog_title", { p_item: item }); expect(result.error).toBeNull();
    fixtures.push({ item, registration: result.data });
  }
});
test.beforeEach(async () => {
  const ids = fixtures.map(value => value.registration.id);
  for (const table of ["ratings", "collection_states", "favorites", "list_items"]) expect((await admin.from(table).delete().in("title_id", ids)).error).toBeNull();
  for (const name of ["Películas QA reales%", "Selección de borrador%", "Picker %", "Acceso compartido%", "Portada QA%"])
    expect((await admin.from("lists").delete().like("name", name).in("owner_id", ids)).error).toBeNull();
});
test.afterAll(async () => { for (const value of fixtures) expect((await admin.from("titles").delete().eq("id", value.registration.id)).error).toBeNull(); });
async function login(page: Page, account = "A") {
  await page.goto("/#inicio");
  await fillSignIn(page, process.env[`ASTRA_AUTH_${account}_EMAIL`]!, process.env[`ASTRA_AUTH_${account}_PASSWORD`]!);
  await expect(page.getByRole("heading", { name: greeting(account === "A" ? "Ana" : "Bruno") })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aún no has puntuado nada", exact: true })).toBeVisible();
}
async function catalog(page: Page) {
  const calls: { provider: string; mediaType: string; action: string }[] = [];
  await page.route(url => url.pathname === "/functions/v1/catalog", async route => {
    const request = route.request().postDataJSON();
    calls.push(request);
    const match = fixtures.find(value => value.item.provider === request.provider && value.item.mediaType === request.mediaType && value.item.externalId === request.id);
    await route.fulfill({ json: { data: request.action === "schedule" ? schedule(request.mediaType, request.id) : request.action === "detail" ? { action: "detail", ...match } : { action: request.action, items: fixtures.filter(value => value.item.provider === request.provider && value.item.mediaType === request.mediaType).map(value => value.item), page: request.page, hasNextPage: false }, meta: { provider: request.provider, language: request.language, cache: "miss", expiresAt: "2026-12-05T00:00:00Z" } } });
  });
  return calls;
}
// Horarios simulados del proxy: la serie tiene episodio próximo, el resto no publica fechas.
function schedule(mediaType: string, id: string) {
  return { action: "schedule", id, status: null, events: mediaType === "series"
    ? [{ kind: "episode", date: upcoming, airingAt: null, season: 2, episode: 1, name: "Regreso" }] : [] };
}
const desktopRail = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const detail = (page: Page) => page.locator("dialog.astra-detail");
const average = (page: Page) => page.getByTestId("personal-average");
const tile = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^Ver ficha de ${name}`) });
async function open(page: Page, type: number) {
  await navigate(page, "Descubrir");
  await page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("prueba");
  await page.getByRole("button", { name: `Ver información de ${fixtures[type].item.name}`, exact: true }).click();
  if (desktopRail(page)) await expect(detail(page).getByRole("region", { name: "Tu valoración" })).toBeVisible();
  else await expect(rateButton(page)).toBeEnabled();
}
// En móvil la valoración vive en su propia hoja sobre la ficha.
const rateButton = (page: Page) => detail(page).getByRole("button", { name: /^Tu valoración:/ });
const rateSheet = (page: Page) => page.locator("dialog.astra-rs-dialog");
async function ratings(page: Page) {
  if (desktopRail(page) || await rateSheet(page).isVisible()) return;
  await rateButton(page).click();
  await expect(rateSheet(page).getByRole("heading", { level: 2 })).toBeVisible();
}
async function closeRatings(page: Page) {
  if (!await rateSheet(page).isVisible()) return;
  await page.keyboard.press("Escape");
  await expect(rateSheet(page)).toHaveCount(0);
  await expect(rateButton(page)).toBeFocused();
}
async function close(page: Page) {
  await closeRatings(page);
  await page.keyboard.press("Escape");
  await expect(detail(page)).toHaveCount(0);
}
async function rate(page: Page, label: string, value: number, keepOpen = false) {
  await ratings(page);
  // En la hoja móvil cada temporada se elige con su chip antes de puntuarla.
  const chip = rateSheet(page).getByRole("group", { name: "Temporadas" }).getByRole("button", { name: label, exact: true });
  if (!desktopRail(page) && await chip.count()) await chip.click();
  await pickStars(page.getByRole("slider", { name: `Nota: ${label}`, exact: true }), value);
  await expect(detail(page).getByRole("status").filter({ hasText: /Nota (guardada|quitada)/ })).toBeVisible();
  if (!keepOpen) await closeRatings(page);
}
async function setWatchlist(page: Page, on: boolean) {
  const { control, close: done } = await watchlistControl(page);
  await control.click();
  await expectWatchlist(control, on);
  await done();
}
async function watchlistDisabled(page: Page) {
  const { control, close: done } = await watchlistControl(page);
  await expect(control).toBeDisabled();
  await done();
}
async function sortBy(page: Page, label: string) {
  const select = page.getByRole("combobox", { name: "Ordenar títulos", exact: true });
  if (desktopRail(page)) await select.selectOption({ label });
  else {
    await page.getByRole("button", { name: /^Ordenar por:/ }).click();
    await page.getByRole("dialog", { name: "Ordenar por" }).getByRole("button", { name: label, exact: true }).click();
  }
}
async function expectSort(page: Page, label: string) {
  const select = page.getByRole("combobox", { name: "Ordenar títulos", exact: true });
  if (desktopRail(page)) await expect(select.locator("option:checked")).toHaveText(label);
  else await expect(page.getByRole("button", { name: `Ordenar por: ${label}`, exact: true })).toBeVisible();
}

// AST-058: quitar un título de una lista pide confirmación.
async function confirmRemoval(page: Page) {
  const dialog = page.getByRole("dialog", { name: "¿Quitar de la lista?", exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Quitar", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

test("movie rating, Favorite, watchlist and real lists survive reload; removal updates collection", async ({ page }) => {
  const listName = `Películas QA reales ${test.info().project.name}`;
  await catalog(page); await login(page);
  await navigate(page, "Listas"); await page.getByRole("button", { name: "Nueva lista", exact: true }).first().click();
  await page.getByLabel("Nombre de la lista", { exact: true }).fill(listName);
  await page.getByRole("button", { name: "Crear lista", exact: true }).click();
  await expect(page.getByRole("heading", { name: listName, exact: true })).toBeVisible();
  const toast = page.locator(".astra-notice-toast");
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Cerrar aviso", exact: true }).click();
  await expect(toast).toHaveCount(0);
  await open(page, 0);
  await page.getByRole("button", { name: "Añadir a Favoritas", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quitar de Favoritas", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Guardar en tus listas", exact: true }).click();
  await page.getByRole("checkbox", { name: "Por ver", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Por ver", exact: true })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("checkbox", { name: listName, exact: true }).click();
  await expect(page.getByRole("checkbox", { name: listName, exact: true })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await rate(page, "Mi puntuación", 4.5, true);
  await expect(toast).toBeVisible();
  await expect(toast).toHaveCount(0, { timeout: 4500 });
  await closeRatings(page);
  await expect(average(page)).toHaveText("4,5");
  await watchlistDisabled(page);
  await close(page); await navigate(page, "Inicio");
  await expect(tile(page, "Árbol de prueba")).toHaveAccessibleName(/4,5\/5\.$/);
  await page.reload(); await expect(tile(page, "Árbol de prueba")).toBeVisible();
  await tile(page, "Árbol de prueba").click();
  await ratings(page);
  await expect(page.getByRole("slider", { name: "Nota: Mi puntuación", exact: true })).toHaveAttribute("aria-valuenow", "4.5");
  await rate(page, "Mi puntuación", 5); await expect(average(page)).toHaveText("5,0");
  await rate(page, "Mi puntuación", 5);
  await expect(average(page)).toHaveText("-");
  await expect(page.getByRole("button", { name: "Quitar de Favoritas", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Guardar en tus listas", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: listName, exact: true })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await close(page);
  await expect(page.getByRole("heading", { name: "Aún no has puntuado nada", exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("personal-empty.png"), fullPage: true });
});
test("TV seasons average only saved notes; anime uses its real entry without a fabricated number", async ({ page }) => {
  const calls = await catalog(page); await login(page); await open(page, 1);
  await rate(page, "Temporada 1", 3.5); await expect(average(page)).toHaveText("3,5");
  await rate(page, "Temporada 2", 5); await expect(average(page)).toHaveText("4,3");
  const watching = page.getByRole("button", { name: "Viendo", exact: true });
  await watching.click();
  await expect(watching).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: test.info().outputPath("season-ratings.png"), fullPage: true });
  await rate(page, "Temporada 2", 5);
  await expect(average(page)).toHaveText("3,5");
  await close(page); await open(page, 2);
  expect(calls.some(call => call.action === "search" && call.mediaType === "anime" && call.provider === "tmdb")).toBe(true);
  expect(calls.some(call => call.action === "search" && call.mediaType === "anime" && call.provider === "anilist")).toBe(true);
  await ratings(page);
  await expect(detail(page).getByText(/Valoras esta entrega tal como aparece en AniList/)).toBeVisible();
  await expect(detail(page).getByText(/Temporada [0-9]/)).toHaveCount(0);
  await rate(page, "Anime de prueba", 4); await expect(average(page)).toHaveText("4,0");
  await close(page); await navigate(page, "Inicio");
  await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(2);
  await page.reload(); await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(2);
});
test("collection filtering, ordering, loading failure and retry use real private rows", async ({ page }) => {
  await catalog(page); await login(page);
  const user = process.env.ASTRA_AUTH_A_ID!;
  for (const value of fixtures) expect((await admin.from("ratings").insert({ user_id: user, title_id: value.registration.id, season_id: value.registration.seasons[0]?.id ?? null, score: 4 })).error).toBeNull();
  let broken = true;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(url => url.pathname === "/rest/v1/ratings", async route => { await gate; return broken ? route.fulfill({ status: 503, json: { message: "private SQL trace" } }) : route.continue(); });
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Cargando tu colección" })).toBeVisible();
  release();
  const region = page.getByRole("region", { name: "Mi colección", exact: true });
  await expect(region.getByRole("alert")).toContainText("No pudimos actualizar");
  await expect(page.getByText("private SQL trace")).toHaveCount(0);
  broken = false; await page.getByRole("button", { name: "Reintentar colección", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(3);
  const types = page.getByRole("group", { name: "Filtrar por tipo", exact: true });
  await types.getByRole("button", { name: "Series", exact: true }).click(); await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(1);
  await types.getByRole("button", { name: "Todas", exact: true }).click(); await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(3);
  await sortBy(page, "Año de estreno");
  await expect(page.getByRole("button", { name: /^Ver ficha de/ }).first()).toHaveAccessibleName(/^Ver ficha de Árbol de prueba/);
  await navigate(page, "Descubrir"); await navigate(page, "Inicio"); await expectSort(page, "Año de estreno");
  await page.reload(); await expectSort(page, "Año de estreno");
  await page.screenshot({ path: test.info().outputPath("personal-rated.png"), fullPage: true });
});
test("a saved rating is isolated when switching accounts", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 0); await rate(page, "Mi puntuación", 4.5); await close(page);
  await logout(page);
  await login(page, "B"); await expect(tile(page, "Árbol de prueba")).toHaveCount(0);
  await open(page, 0); await expect(average(page)).toHaveText("-");
});

test("a failed write preserves the saved score and requires refreshing before another save", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 0); await rate(page, "Mi puntuación", 3.5, true);
  let broken = true;
  await page.route(url => url.pathname === "/rest/v1/rpc/set_personal_rating", route => broken ? route.fulfill({ status: 503, json: { message: "private database diagnostic" } }) : route.continue());
  const slider = page.getByRole("slider", { name: "Nota: Mi puntuación", exact: true });
  await pickStars(slider, 5);
  await expect(detail(page).getByRole("alert")).toContainText("No pudimos confirmar");
  await expect(page.getByText("private database diagnostic")).toHaveCount(0);
  await expect(average(page)).toHaveText("3,5");
  await expect(slider).toHaveAttribute("aria-disabled", "true");
  broken = false; await detail(page).getByRole("button", { name: "Reintentar colección", exact: true }).click();
  await expect(slider).not.toHaveAttribute("aria-disabled", "true");
  await rate(page, "Mi puntuación", 5);
  await expect(average(page)).toHaveText("5,0");
});

test("removing a first rating resets the stars and keeps keyboard focus", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 0); await ratings(page);
  const slider = page.getByRole("slider", { name: "Nota: Mi puntuación", exact: true });
  for (const score of [4.5, 3.5]) {
    await rate(page, "Mi puntuación", score, true);
    await rate(page, "Mi puntuación", score, true);
    await expect(average(page)).toHaveText("-");
    await expect(slider).toHaveAttribute("aria-valuetext", "Sin puntuar");
    await expect(slider).toBeFocused();
  }
  await slider.press("End");
  await expect(average(page)).toHaveText("5,0");
  await rate(page, "Mi puntuación", 5, true);
  const rows = await admin.from("ratings").select("id").eq("title_id", fixtures[0].registration.id);
  expect(rows.error).toBeNull(); expect(rows.data).toEqual([]);
});

test("a stale tab cannot return a rated title to Por ver", async ({ page, context }) => {
  await catalog(page); await login(page); await open(page, 0);
  const second = await context.newPage();
  await catalog(second); await second.goto("/#descubrir"); await open(second, 0);
  await rate(second, "Mi puntuación", 4.5);
  // The first tab still has the old, unrated snapshot and can submit the stale action.
  const { control, close: done } = await watchlistControl(page);
  await control.click();
  await expect(average(page)).toHaveText("4,5");
  await expect(control).toBeDisabled();
  await done();
  const rows = await admin.from("collection_states").select("in_watchlist").eq("title_id", fixtures[0].registration.id).eq("user_id", process.env.ASTRA_AUTH_A_ID!);
  expect(rows.error).toBeNull(); expect(rows.data).toEqual([{ in_watchlist: false }]);
  await close(page); await navigate(page, "Por ver");
  await expect(tile(page, "Árbol de prueba")).toHaveCount(0);
  await second.close();
});

test("Por ver and Favoritas persist after reload, update cards and stay private", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 0);
  await page.getByRole("button", { name: "Añadir a Favoritas", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quitar de Favoritas", exact: true })).toBeEnabled();
  await setWatchlist(page, true);
  await close(page); await navigate(page, "Por ver");
  await page.reload();
  const heart = page.getByRole("button", { name: "Quitar de Favoritas: Árbol de prueba", exact: true });
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Quitar de la lista: Árbol de prueba", exact: true }).click();
  await confirmRemoval(page);
  await expect(page.getByRole("heading", { name: "Tu lista está vacía" })).toBeVisible();
  await logout(page);
  await login(page, "B"); await navigate(page, "Favoritas");
  await expect(page.getByRole("heading", { name: "Sin favoritas" })).toBeVisible();
  await open(page, 0);
  await expect(page.getByRole("button", { name: "Añadir a Favoritas", exact: true })).toBeEnabled();
  await close(page);
  await logout(page);
  await login(page); await navigate(page, "Favoritas");
  await expect(heart).toBeEnabled();
  await heart.click();
  await expect(page.getByRole("heading", { name: "Sin favoritas" })).toBeVisible();
});

test("Viendo and calendar share real following independently of Por ver and rating", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 1);
  await setWatchlist(page, true);
  const watching = page.getByRole("button", { name: "Viendo", exact: true });
  await watching.click();
  await expect(watching).toHaveAttribute("aria-pressed", "true");
  await rate(page, "Temporada 1", 4.5);
  await watchlistDisabled(page);
  await close(page); await navigate(page, "Viendo");
  await page.reload();
  await expect(page.getByRole("button", { name: "Ver ficha de Serie de prueba", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver calendario", exact: true }).click();
  // La agenda abre en el estreno más cercano del mes o en «Próximos».
  const agenda = page.locator("section.ac-agenda");
  await expect(agenda.getByRole("button", { name: "Ver ficha de Serie de prueba · Estreno T2", exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: test.info().outputPath("calendario-seguimiento.png"), fullPage: true });
  await page.getByRole("button", { name: /^Viendo ahora/ }).click();
  await page.getByRole("button", { name: "Quitar de la lista: Serie de prueba", exact: true }).click();
  await confirmRemoval(page);
  await expect(page.getByRole("heading", { name: "No tienes nada en progreso" })).toBeVisible();
  await page.getByRole("button", { name: "Ver calendario", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tu calendario está vacío" })).toBeVisible();
  await navigate(page, "Inicio");
  await expect(tile(page, "Serie de prueba")).toBeVisible();
});

test("calendar shows real schedules per account, retries failures, changes month and reflects unfollowing", async ({ page }) => {
  await catalog(page);
  const airing = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000); airing.setUTCHours(15, 0, 0, 0);
  let animeCalls = 0;
  await page.route(url => url.pathname === "/functions/v1/catalog", async route => {
    const request = route.request().postDataJSON();
    if (request.action !== "schedule" || request.mediaType !== "anime") { await route.fallback(); return; }
    if (++animeCalls === 1) { await route.fulfill({ status: 503, json: { error: { code: "provider_unavailable", message: "x" } } }); return; }
    await route.fulfill({ json: { data: { action: "schedule", id: request.id, status: "RELEASING", events: [{ kind: "episode", date: airing.toISOString().slice(0, 10), airingAt: airing.toISOString(), season: null, episode: 7, name: null }] },
      meta: { provider: request.provider, language: request.language, cache: "miss", expiresAt: "2026-12-10T00:00:00Z" } } });
  });
  for (const { registration } of fixtures) expect((await admin.from("collection_states").upsert({ user_id: process.env.ASTRA_AUTH_A_ID!, title_id: registration.id, is_following: true })).error).toBeNull();
  await login(page); await navigate(page, "Calendario");
  const agenda = page.locator("section.ac-agenda");
  await expect(agenda.getByRole("button", { name: "Ver ficha de Serie de prueba · Estreno T2", exact: true })).toBeVisible();
  // La película seguida no tiene fecha publicada; el anime falla y se reintenta sin perder el resto.
  await expect(page.getByRole("region", { name: "Sin fecha confirmada" }).getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos consultar las fechas de Anime de prueba" })).toBeVisible();
  await page.getByRole("button", { name: "Reintentar fechas", exact: true }).click();
  const animeEntry = page.getByRole("button", { name: "Ver ficha de Anime de prueba · Episodio 7", exact: true });
  if (!await animeEntry.isVisible()) await page.getByRole("button", { name: "Ver próximos", exact: true }).click();
  await expect(animeEntry).toBeVisible();
  await expect(animeEntry.locator("time")).toHaveText(/^\d{2}:\d{2}$/);
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos consultar las fechas" })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("calendario-real.png"), fullPage: true });
  // Un mes lejano no tiene eventos; elegir un día vacío lo comunica.
  for (let step = 0; step < 6; step++) await page.getByRole("button", { name: "Mes siguiente", exact: true }).click();
  await expect(page.locator(".ac-month-summary strong")).toHaveText("0");
  await page.locator(".ac-day").first().click();
  await expect(page.getByRole("heading", { name: "Sin estrenos por aquí" })).toBeVisible();
  await page.getByRole("button", { name: "hoy", exact: true }).click();
  // Abrir la ficha desde el evento y dejar de seguir la serie la retira del calendario.
  await page.getByRole("button", { name: "Ver próximos", exact: true }).click();
  await agenda.getByRole("button", { name: "Ver ficha de Serie de prueba · Estreno T2", exact: true }).click();
  const watching = detail(page).getByRole("button", { name: "Viendo", exact: true });
  await expect(watching).toHaveAttribute("aria-pressed", "true");
  await watching.click();
  await expect(watching).toHaveAttribute("aria-pressed", "false");
  await close(page);
  await expect(agenda.getByRole("button", { name: /^Ver ficha de Serie de prueba/ })).toHaveCount(0);
  await expect(animeEntry).toBeVisible();
  // Otra cuenta no ve los títulos seguidos de la primera.
  await logout(page); await login(page, "B"); await navigate(page, "Calendario");
  await expect(page.getByRole("heading", { name: "Tu calendario está vacío" })).toBeVisible();
  await expect(page.getByText("Abre una serie o anime y actívale «Seguir para calendario».")).toBeVisible();
});

test("Tus listas shows only active sharing and owner edits survive reload and refresh", async ({ page, context, baseURL }) => {
  const owner = process.env.ASTRA_AUTH_A_ID!, reader = process.env.ASTRA_AUTH_B_ID!;
  const listId = crypto.randomUUID(), hiddenId = crypto.randomUUID();
  const suffix = test.info().project.name;
  const oldName = `Compartida QA ${suffix}`, newName = `Editada QA ${suffix}`, hiddenName = `Privada QA ${suffix}`;
  expect((await admin.from("lists").insert([
    { id: listId, owner_id: owner, name: oldName, description: "Descripción inicial" },
    { id: hiddenId, owner_id: owner, name: hiddenName, description: "" },
  ])).error).toBeNull();
  try {
    expect((await admin.from("list_members").insert([{ list_id: listId, user_id: reader, role: "editor", status: "invited" },
      { list_id: hiddenId, user_id: reader, role: "viewer", status: "invited" }])).error).toBeNull();
    expect((await admin.from("list_items").insert({ list_id: listId, title_id: fixtures[0].registration.id })).error).toBeNull();

    // A separate browser context uses an independent authenticated session.
    const readerContext = await context.browser()!.newContext({ baseURL, viewport: page.viewportSize()! });
    try {
      const readerPage = await readerContext.newPage(); await login(readerPage, "B"); await navigate(readerPage, "Listas");
      const card = (name: string) => readerPage.getByRole("region", { name: "Compartidas conmigo", exact: true }).getByRole("button", { name: new RegExp(`^${name}`) });
      await expect(readerPage.getByRole("heading", { name: "Tus listas", exact: true })).toBeVisible();
      const sharedRegion = readerPage.getByRole("region", { name: "Compartidas conmigo", exact: true });
      // Las invitaciones pendientes no son listas compartidas hasta que se aceptan.
      await expect(sharedRegion.getByText(oldName, { exact: true })).toHaveCount(0);
      const readerClient = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
      expect((await readerClient.auth.signInWithPassword({ email: process.env.ASTRA_AUTH_B_EMAIL!, password: process.env.ASTRA_AUTH_B_PASSWORD! })).error).toBeNull();
      expect((await readerClient.from("list_members").update({ status: "active" }).eq("list_id", listId).eq("user_id", reader)).error).toBeNull();
      await expect(readerPage.getByRole("button", { name: "Actualizar listas", exact: true })).toHaveCount(0);
      await expect(card(oldName)).toBeVisible();
      await expect(card(oldName)).toContainText("Edición");
      await expect(sharedRegion.getByText(hiddenName, { exact: true })).toHaveCount(0);
      await readerPage.screenshot({ path: test.info().outputPath("listas-compartidas.png"), fullPage: true });
      await card(oldName).click();
      await expect(readerPage.getByRole("heading", { name: oldName, exact: true })).toBeVisible();
      await expect(readerPage.getByRole("button", { name: "Acciones de la lista", exact: true })).toHaveCount(0);
      const denied = await readerClient.from("lists").update({ name: "Cambio sin permiso" }).eq("id", listId).select("id");
      expect(denied.error).toBeNull(); expect(denied.data).toEqual([]);

      await login(page); await page.goto(`/#lista/${listId}`);
      await page.locator("summary[aria-label='Acciones de la lista']").click();
      await page.getByRole("button", { name: "Editar lista", exact: true }).click();
      const form = page.getByRole("dialog", { name: "Editar lista", exact: true });
      await expect(form.getByLabel("Nombre de la lista")).toHaveValue(oldName);
      await expect(form.getByLabel("Descripción")).toHaveValue("Descripción inicial");
      await form.getByLabel("Nombre de la lista").fill("   ");
      await expect(form.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
      await form.getByLabel("Nombre de la lista").fill(`  ${newName}  `);
      await form.getByLabel("Descripción").fill("Descripción actualizada");
      await page.screenshot({ path: test.info().outputPath("editar-lista.png"), fullPage: true });
      await form.getByRole("button", { name: "Guardar cambios" }).click();
      await expect(page.getByRole("heading", { name: newName, exact: true })).toBeVisible();
      await page.reload(); await expect(page.getByRole("heading", { name: newName, exact: true })).toBeVisible();
      await expect(page.getByText("Descripción actualizada", { exact: true })).toBeVisible();
      await navigate(readerPage, "Listas");
      await expect(card(newName)).toBeVisible();
      await readerPage.goto(`/#lista/${hiddenId}`);
      await expect(readerPage.getByRole("heading", { name: "Esta lista no está disponible" })).toBeVisible();
      await expect(readerPage.getByText(hiddenName, { exact: true })).toHaveCount(0);
    } finally { await readerContext.close(); }
  } finally {
    expect((await admin.from("lists").delete().in("id", [listId, hiddenId])).error).toBeNull();
  }
});

// AST-023/024/028: provider responses are fixtures; all account/list writes use local RLS.
const listPicker = (page: Page) => page.locator("dialog.astra-sheet");
async function openPicker(page: Page) {
  await detail(page).getByRole("button", { name: "Guardar en tus listas", exact: true }).click();
  await expect(listPicker(page)).toBeVisible();
  return listPicker(page);
}
async function closeSheetAndDetail(page: Page) {
  await page.keyboard.press("Escape"); await expect(listPicker(page)).toHaveCount(0);
  await page.keyboard.press("Escape"); await expect(detail(page)).toHaveCount(0);
}

test("list draft selection and adding/removing titles preserve personal ratings", async ({ page }) => {
  await catalog(page); await login(page);
  await navigate(page, "Listas"); await page.getByRole("button", { name: "Nueva lista", exact: true }).first().click();
  const name = `Selección de borrador ${test.info().project.name}`;
  await page.getByLabel("Nombre de la lista", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Seleccionar títulos (0)", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("prueba");
  await dialog.getByRole("button", { name: "Seleccionar Árbol de prueba", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Quitar selección de Árbol de prueba", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Volver al formulario", exact: true }).click();
  await expect(dialog.getByLabel("Nombre de la lista", { exact: true })).toHaveValue(name);
  await expect(dialog.getByRole("button", { name: "Seleccionar títulos (1)", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Crear lista", exact: true }).click();
  await expect(tile(page, "Árbol de prueba")).toBeVisible();
  const listId = new URL(page.url()).hash.slice("#lista/".length);
  await page.getByRole("button", { name: "Añadir títulos", exact: true }).click();
  await dialog.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("prueba");
  await dialog.getByRole("button", { name: "Seleccionar Serie de prueba", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Quitar selección de Serie de prueba", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Añadir títulos", exact: true })).toBeFocused();
  await tile(page, "Árbol de prueba").click();
  await rate(page, "Mi puntuación", 4.5); await close(page);
  const removeTree = page.getByRole("button", { name: "Quitar de la lista: Árbol de prueba", exact: true });
  await removeTree.click();
  // Cancelar no quita nada y devuelve el foco a la X.
  await page.getByRole("dialog", { name: "¿Quitar de la lista?", exact: true }).getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(tile(page, "Árbol de prueba")).toHaveCount(1);
  await expect(removeTree).toBeFocused();
  await removeTree.click();
  await confirmRemoval(page);
  await expect(tile(page, "Árbol de prueba")).toHaveCount(0);
  const score = await admin.from("ratings").select("score").eq("user_id", process.env.ASTRA_AUTH_A_ID!).eq("title_id", fixtures[0].registration.id);
  expect(score.data).toEqual([{ score: 4.5 }]);
  await page.reload(); await expect(tile(page, "Serie de prueba")).toBeVisible();
  expect((await admin.from("list_items").select("title_id").eq("list_id", listId)).data).toEqual([{ title_id: fixtures[1].registration.id }]);
  await page.screenshot({ path: test.info().outputPath("list-selection.png"), fullPage: true });
});

test("save in multiple real lists recovers a failed mutation without a phantom selection", async ({ page }) => {
  await catalog(page); await login(page);
  const names = [`Picker uno ${test.info().project.name}`, `Picker dos ${test.info().project.name}`];
  for (const name of names) expect((await admin.from("lists").insert({ owner_id: process.env.ASTRA_AUTH_A_ID!, name })).error).toBeNull();
  // Abrir Tus listas recarga las listas creadas fuera de esta sesión.
  await navigate(page, "Listas"); await expect(page.getByRole("button", { name: new RegExp(`^${names[0]}`) })).toBeVisible();
  await open(page, 0);
  let picker = await openPicker(page);
  await picker.getByRole("checkbox", { name: names[0], exact: true }).click();
  await expect(picker.getByRole("status").filter({ hasText: "Lista actualizada" })).toBeVisible();
  let broken = true;
  await page.route(url => url.pathname === "/rest/v1/rpc/set_list_item", route => broken ? route.fulfill({ status: 503, json: { message: "private SQL detail" } }) : route.continue());
  await picker.getByRole("checkbox", { name: names[1], exact: true }).click();
  await expect(picker.getByRole("alert")).toContainText("No pudimos confirmar");
  await expect(picker.getByRole("checkbox", { name: names[1], exact: true })).not.toBeChecked();
  await expect(picker.getByRole("checkbox", { name: names[0], exact: true })).toBeChecked();
  await expect(page.getByText("private SQL detail")).toHaveCount(0);
  broken = false; await picker.getByRole("button", { name: "Reintentar colección", exact: true }).click();
  await picker.getByRole("checkbox", { name: names[1], exact: true }).click();
  await expect(picker.getByRole("status").filter({ hasText: "Lista actualizada" })).toBeVisible();
  await page.reload(); await open(page, 0);
  picker = await openPicker(page);
  for (const name of names) await expect(picker.getByRole("checkbox", { name, exact: true })).toBeChecked();
  await picker.getByRole("checkbox", { name: names[0], exact: true }).click();
  await expect(picker.getByRole("status").filter({ hasText: "Lista actualizada" })).toBeVisible();
  await expect(picker.getByRole("checkbox", { name: names[0], exact: true })).not.toBeChecked();
  await expect(picker.getByRole("checkbox", { name: names[1], exact: true })).toBeChecked();
});

test("exact username invitations, acceptance, shared editing, downgrade and revocation", async ({ page, browser }) => {
  await catalog(page); await login(page);
  const name = `Acceso compartido ${test.info().project.name}`;
  const created = await admin.from("lists").insert({ owner_id: process.env.ASTRA_AUTH_A_ID!, name }).select("id").single();
  expect(created.error).toBeNull(); const listId = created.data!.id;
  const member = await admin.from("profiles").select("username").eq("id", process.env.ASTRA_AUTH_B_ID!).single(); expect(member.error).toBeNull();
  await page.goto(`/#lista/${listId}`);
  await page.getByRole("button", { name: "Compartir y gestionar acceso", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "@usuario", exact: true }).fill(`@${member.data!.username}`);
  await dialog.getByRole("combobox", { name: "Acceso", exact: true }).selectOption("editor");
  await dialog.getByRole("button", { name: "Enviar invitación", exact: true }).click();
  await expect(dialog.getByText("Invitación pendiente", { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("list-access.png"), fullPage: true });
  const context = await browser.newContext({ baseURL: new URL(page.url()).origin, viewport: page.viewportSize()! });
  try {
    const other = await context.newPage(); await catalog(other); await login(other, "B"); await navigate(other, "Listas");
    const inbox = other.getByRole("region", { name: "Invitaciones pendientes", exact: true });
    await expect(inbox.getByText(name, { exact: true })).toBeVisible();
    await other.screenshot({ path: test.info().outputPath("list-invitation.png"), fullPage: true });
    await inbox.getByRole("button", { name: `Aceptar ${name}`, exact: true }).click();
    await expect(inbox.getByText(name, { exact: true })).toHaveCount(0);
    await other.goto(`/#lista/${listId}`); await expect(other.getByRole("button", { name: "Añadir títulos", exact: true })).toBeVisible();
    await other.getByRole("button", { name: "Añadir títulos", exact: true }).click();
    await other.getByRole("dialog").getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("prueba");
    await other.getByRole("button", { name: "Seleccionar Árbol de prueba", exact: true }).click();
    await expect(other.getByRole("button", { name: "Quitar selección de Árbol de prueba", exact: true })).toHaveAttribute("aria-pressed", "true");
    await other.keyboard.press("Escape");
    await tile(other, "Árbol de prueba").click();
    await expect((await openPicker(other)).getByRole("checkbox", { name: `${name} · Edición`, exact: true })).toBeChecked();
    await closeSheetAndDetail(other);
    await page.keyboard.press("Escape"); await page.reload();
    await expect(tile(page, "Árbol de prueba")).toBeVisible();
    await page.getByRole("button", { name: "Compartir y gestionar acceso", exact: true }).click();
    await dialog.getByRole("combobox", { name: `Acceso de @${member.data!.username}`, exact: true }).selectOption("viewer");
    await expect(dialog.getByRole("status").filter({ hasText: "Permiso actualizado" })).toBeVisible();
    await other.reload(); await expect(tile(other, "Árbol de prueba")).toBeVisible();
    await expect(other.getByRole("button", { name: "Añadir títulos", exact: true })).toHaveCount(0);
    await tile(other, "Árbol de prueba").click();
    const reader = await openPicker(other);
    await expect(reader.getByRole("checkbox", { name: `${name} · Lectura`, exact: true })).toBeChecked();
    await expect(reader.getByRole("checkbox", { name: `${name} · Lectura`, exact: true })).toBeDisabled();
    await closeSheetAndDetail(other);
    await dialog.getByRole("button", { name: `Retirar acceso a @${member.data!.username}`, exact: true }).click();
    await expect(dialog.getByText(`@${member.data!.username}`, { exact: true })).toHaveCount(0);
    await other.reload(); await expect(other.getByRole("heading", { name: "Esta lista no está disponible", exact: true })).toBeVisible();
  } finally { await context.close(); }
});

// PNG 1×1 válido: la portada se valida por firma y tipo antes de subirla.
const COVER_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
test("owner list cover is visible to active participants, who also see each other's scores", async ({ page, browser }) => {
  await catalog(page); await login(page);
  const name = `Portada QA ${test.info().project.name}`;
  const created = await admin.from("lists").insert({ owner_id: process.env.ASTRA_AUTH_A_ID!, name }).select("id").single();
  expect(created.error).toBeNull(); const listId = created.data!.id;
  const movie = fixtures[0].registration.id;
  expect((await admin.from("list_items").insert({ list_id: listId, title_id: movie })).error).toBeNull();
  expect((await admin.from("list_members").insert({ list_id: listId, user_id: process.env.ASTRA_AUTH_B_ID!, role: "viewer", status: "active" })).error).toBeNull();
  expect((await admin.from("ratings").insert([{ user_id: process.env.ASTRA_AUTH_A_ID!, title_id: movie, score: 4 },
    { user_id: process.env.ASTRA_AUTH_B_ID!, title_id: movie, score: 2.5 }])).error).toBeNull();
  await page.goto(`/#lista/${listId}`);
  await page.locator("summary[aria-label='Acciones de la lista']").click();
  await page.getByRole("button", { name: "Editar lista", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Subir foto").setInputFiles({ name: "portada.png", mimeType: "image/png", buffer: COVER_PNG });
  await expect(form.locator(".astra-list-cover-thumb img")).toHaveAttribute("src", /^blob:/);
  await form.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(form).toHaveCount(0);
  const saved = await admin.from("lists").select("cover_path").eq("id", listId).single();
  expect(saved.data?.cover_path).toMatch(new RegExp(`^${listId}/[0-9a-f-]+\\.png$`));
  await expect(page.locator("header img").first()).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/list-covers\//);
  const context = await browser.newContext({ baseURL: new URL(page.url()).origin, viewport: page.viewportSize()! });
  try {
    const other = await context.newPage(); await catalog(other);
    await other.goto("/#inicio");
    await fillSignIn(other, process.env.ASTRA_AUTH_B_EMAIL!, process.env.ASTRA_AUTH_B_PASSWORD!);
    await expect(other.getByRole("heading", { name: greeting("Bruno") })).toBeVisible();
    await navigate(other, "Listas");
    const card = other.getByRole("button", { name: new RegExp(`^${name}`) });
    await expect(card.locator("img")).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/list-covers\//);
    await card.click();
    const notes = other.getByRole("button", { name: /^Notas de la lista: Árbol de prueba/ });
    await expect(notes).toHaveAccessibleName(/3,3\/5 · 2 de 2 puntuaron/);
    await notes.click();
    const sheet = other.getByRole("dialog");
    await expect(sheet.getByRole("listitem").filter({ hasText: "Ana" })).toContainText("4,0 / 5");
    await expect(sheet.getByRole("listitem").filter({ hasText: "(tú)" })).toContainText("2,5 / 5");
    await other.screenshot({ path: test.info().outputPath("list-cover-shared.png"), fullPage: true });
    await other.keyboard.press("Escape");
    // Retirar la foto vuelve al mosaico y borra el objeto del bucket.
    await page.locator("summary[aria-label='Acciones de la lista']").click();
    await page.getByRole("button", { name: "Editar lista", exact: true }).click();
    await form.getByRole("button", { name: "Quitar foto", exact: true }).click();
    await form.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    await expect(form).toHaveCount(0);
    expect((await admin.from("lists").select("cover_path").eq("id", listId).single()).data?.cover_path).toBeNull();
    await expect.poll(async () => (await admin.storage.from("list-covers").list(listId)).data?.length).toBe(0);
  } finally { await context.close(); }
});

test("pending invitations can be rejected from Tus listas without opening the list", async ({ page }) => {
  const name = `Rechazar QA ${test.info().project.name}`;
  const list = await admin.from("lists").insert({ owner_id: process.env.ASTRA_AUTH_B_ID!, name }).select("id").single(); expect(list.error).toBeNull();
  try {
    expect((await admin.from("list_members").insert({ list_id: list.data!.id, user_id: process.env.ASTRA_AUTH_A_ID!, role: "viewer" })).error).toBeNull();
    await login(page); await navigate(page, "Listas");
    const inbox = page.getByRole("region", { name: "Invitaciones pendientes", exact: true });
    await inbox.getByRole("button", { name: `Rechazar ${name}`, exact: true }).click();
    await expect(inbox.getByText(name, { exact: true })).toHaveCount(0);
    expect((await admin.from("list_members").select("user_id").eq("list_id", list.data!.id)).data).toEqual([]);
  } finally { expect((await admin.from("lists").delete().eq("id", list.data!.id)).error).toBeNull(); }
});

test("accepting a full list reports capacity and keeps the invitation pending", async ({ page }) => {
  const extras: string[] = [];
  let listId: string | undefined;
  try {
    for (let index = 0; index < 3; index++) {
      const result = await admin.auth.admin.createUser({ email: `capacity-${crypto.randomUUID()}@example.test`, email_confirm: true });
      expect(result.error).toBeNull(); extras.push(result.data.user!.id);
    }
    const name = `Lista llena ${test.info().project.name}`;
    const list = await admin.from("lists").insert({ owner_id: process.env.ASTRA_AUTH_B_ID!, name }).select("id").single();
    expect(list.error).toBeNull(); listId = list.data!.id;
    expect((await admin.from("list_members").insert([
      ...[process.env.ASTRA_AUTH_C_ID!, ...extras].map(user_id => ({ list_id: listId, user_id, status: "active", role: "viewer" })),
      { list_id: listId, user_id: process.env.ASTRA_AUTH_A_ID!, status: "invited", role: "editor" },
    ])).error).toBeNull();
    await login(page); await navigate(page, "Listas");
    await page.getByRole("button", { name: `Aceptar ${name}`, exact: true }).click();
    await expect(page.getByRole("region", { name: "Mi colección", exact: true }).getByRole("alert")).toContainText("5 participantes activos");
    await page.getByRole("button", { name: "Reintentar colección", exact: true }).click();
    await expect(page.getByRole("button", { name: `Aceptar ${name}`, exact: true })).toBeEnabled();
    expect((await admin.from("list_members").select("status").eq("list_id", listId).eq("user_id", process.env.ASTRA_AUTH_A_ID!)).data).toEqual([{ status: "invited" }]);
  } finally {
    if (listId) expect((await admin.from("lists").delete().eq("id", listId)).error).toBeNull();
    for (const id of extras) expect((await admin.auth.admin.deleteUser(id)).error).toBeNull();
  }
});

test("Descubrir cards persist Por ver and a rating removes the saved title", async ({ page }) => {
  await catalog(page); await login(page); await navigate(page, "Descubrir");
  const discovery = page.getByRole("region", { name: "Buscar en el catálogo", exact: true });
  const save = discovery.getByRole("button", { name: "Añadir a Por ver: Árbol de prueba", exact: true });
  await save.click();
  await expect(discovery.getByRole("button", { name: "Quitar de Por ver: Árbol de prueba", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(discovery.getByRole("button", { name: "Quitar de Por ver: Árbol de prueba", exact: true })).toBeVisible();
  await open(page, 0); await rate(page, "Mi puntuación", 4.5); await close(page);
});
