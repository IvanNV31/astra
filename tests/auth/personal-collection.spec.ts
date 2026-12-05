import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { CatalogRegistration, CatalogTitle } from "../../supabase/functions/_shared/catalog-contract";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Personal collection fixtures require local Supabase");
const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const fixtures: { item: CatalogTitle; registration: CatalogRegistration }[] = [];
test.beforeAll(async () => {
  const external = 1000000000 + Math.floor(Math.random() * 500000000);
  for (const [index, mediaType] of (["movie", "series", "anime"] as const).entries()) {
    const item: CatalogTitle = { provider: mediaType === "anime" ? "anilist" : "tmdb", externalId: String(external + index), mediaType, name: ["Árbol de prueba", "Serie de prueba", "Anime de prueba"][index],
      format: mediaType === "anime" ? "TV" : null, originalName: null, overview: "Sinopsis de proveedor de prueba.", posterUrl: null, backdropUrl: null, releaseDate: "2025-01-01", year: 2025 - index, genres: ["Drama"], providerScore: null, providerVoteCount: null, status: null, episodeCount: 12, seasonCount: mediaType === "series" ? 2 : null, runtimeMinutes: 24,
      seasons: mediaType === "series" ? [{ externalId: String(external + 10), number: 1, name: "Temporada uno", episodeCount: 8 }, { externalId: String(external + 11), number: 2, name: "Temporada dos", episodeCount: null }] : [], sourceUrl: "https://www.themoviedb.org/movie/1" };
    const result = await admin.rpc("register_catalog_title", { p_item: item }); expect(result.error).toBeNull();
    fixtures.push({ item, registration: result.data });
  }
});
test.beforeEach(async () => {
  const ids = fixtures.map(value => value.registration.id);
  for (const table of ["ratings", "collection_states", "favorites", "list_items"]) expect((await admin.from(table).delete().in("title_id", ids)).error).toBeNull();
});
test.afterAll(async () => { for (const value of fixtures) expect((await admin.from("titles").delete().eq("id", value.registration.id)).error).toBeNull(); });
async function login(page: Page, account = "A") {
  await page.goto("/#inicio");
  await page.getByLabel("Correo", { exact: true }).fill(process.env[`ASTRA_AUTH_${account}_EMAIL`]!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env[`ASTRA_AUTH_${account}_PASSWORD`]!);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: account === "A" ? "Hola, Ana." : "Hola, Bruno.", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aún no hay títulos aquí", exact: true })).toBeVisible();
}
async function catalog(page: Page) {
  await page.route(url => url.pathname === "/functions/v1/catalog", async route => {
    const request = route.request().postDataJSON();
    const match = fixtures.find(value => value.item.mediaType === request.mediaType && value.item.externalId === request.id);
    await route.fulfill({ json: { data: request.action === "detail" ? { action: "detail", ...match } : { action: "search", items: fixtures.filter(value => value.item.mediaType === request.mediaType).map(value => value.item), page: request.page, hasNextPage: false }, meta: { provider: request.provider, language: request.language, cache: "miss", expiresAt: "2026-12-05T00:00:00Z" } } });
  });
}
async function navigate(page: Page, label: string) {
  await page.getByRole("button", { name: "Vistas", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: label, exact: true }).click();
}
async function open(page: Page, type: number) {
  await navigate(page, "Descubrir");
  await page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("prueba");
  await page.getByRole("button", { name: `Ver información de ${fixtures[type].item.name}`, exact: true }).click();
  await expect(page.getByRole("region", { name: "Tus acciones personales" })).toBeVisible();
}
async function rate(page: Page, label: string, value: string) {
  const select = page.getByRole("combobox", { name: `Nota: ${label}`, exact: true });
  await select.selectOption(value);
  await select.locator("xpath=ancestor::form").getByRole("button", { name: "Guardar nota", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("status").filter({ hasText: "Nota guardada" })).toBeVisible();
}
test("movie rating, Favorite, watchlist and real lists survive reload; removal updates collection", async ({ page }) => {
  const listName = `Películas QA reales ${test.info().project.name}`;
  await catalog(page); await login(page);
  await navigate(page, "Mis listas"); await page.getByRole("button", { name: "Nueva lista", exact: true }).click();
  await page.getByLabel("Nombre de la lista", { exact: true }).fill(listName);
  await page.getByRole("button", { name: "Crear lista", exact: true }).click();
  await expect(page.getByRole("heading", { name: listName, exact: true })).toBeVisible();
  await open(page, 0);
  await page.getByRole("button", { name: "Añadir a Por ver", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quitar de Por ver", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Añadir a Favoritas", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quitar de Favoritas", exact: true })).toBeEnabled();
  await page.getByRole("checkbox", { name: listName, exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("status").filter({ hasText: "Lista actualizada" })).toBeVisible();
  await rate(page, "Mi puntuación", "4.5");
  await expect(page.getByTestId("personal-average")).toHaveText("4,5 / 5");
  await expect(page.getByRole("button", { name: "Añadir a Por ver", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape"); await navigate(page, "Inicio");
  await expect(page.getByText("4,5 / 5", { exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Nota: Mi puntuación", exact: true })).toHaveValue("4.5");
  await rate(page, "Mi puntuación", "5"); await expect(page.getByTestId("personal-average")).toHaveText("5,0 / 5");
  await page.getByRole("button", { name: "Quitar nota", exact: true }).click();
  await expect(page.getByTestId("personal-average")).toHaveText("Sin puntuar");
  await expect(page.getByRole("button", { name: "Quitar de Favoritas", exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: listName, exact: true })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Aún no hay títulos aquí", exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("personal-empty.png"), fullPage: true });
});
test("TV seasons average only saved notes; anime uses its real entry without a fabricated number", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 1);
  await rate(page, "Temporada uno", "3.5"); await expect(page.getByTestId("personal-average")).toHaveText("3,5 / 5");
  await rate(page, "Temporada dos", "5"); await expect(page.getByTestId("personal-average")).toHaveText("4,3 / 5");
  await page.getByRole("button", { name: "Seguir para calendario", exact: true }).click();
  await expect(page.getByRole("button", { name: "Dejar de seguir para calendario", exact: true })).toBeEnabled();
  await page.screenshot({ path: test.info().outputPath("season-ratings.png"), fullPage: true });
  await page.getByRole("combobox", { name: "Nota: Temporada dos", exact: true }).locator("xpath=ancestor::form").getByRole("button", { name: "Quitar nota", exact: true }).click();
  await expect(page.getByTestId("personal-average")).toHaveText("3,5 / 5");
  await page.keyboard.press("Escape"); await open(page, 2);
  await expect(page.getByRole("heading", { name: "Entrada de AniList", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog").getByText(/Temporada [0-9]/)).toHaveCount(0);
  await rate(page, "Anime de prueba", "4"); await expect(page.getByTestId("personal-average")).toHaveText("4,0 / 5");
  await page.keyboard.press("Escape"); await navigate(page, "Inicio");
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
  const region = page.getByRole("region", { name: "Mi colección real", exact: true });
  await expect(region.getByRole("alert")).toContainText("No pudimos actualizar");
  await expect(page.getByText("private SQL trace")).toHaveCount(0);
  broken = false; await page.getByRole("button", { name: "Reintentar colección", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(3);
  await page.getByRole("textbox", { name: "Buscar en tu colección", exact: true }).fill("arbol");
  await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(1);
  await page.getByRole("textbox", { name: "Buscar en tu colección", exact: true }).fill("");
  await page.getByRole("button", { name: "Series", exact: true }).click(); await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(1);
  await page.getByRole("button", { name: "Todas", exact: true }).click(); await expect(page.getByRole("button", { name: /^Ver ficha de/ })).toHaveCount(3);
  await page.getByRole("combobox", { name: "Ordenar títulos", exact: true }).selectOption("year");
  await expect(page.getByRole("button", { name: /^Ver ficha de/ }).first()).toHaveAccessibleName("Ver ficha de Árbol de prueba");
  await navigate(page, "Descubrir"); await navigate(page, "Inicio"); await expect(page.getByRole("combobox", { name: "Ordenar títulos", exact: true })).toHaveValue("year");
  await page.reload(); await expect(page.getByRole("combobox", { name: "Ordenar títulos", exact: true })).toHaveValue("year");
  await page.screenshot({ path: test.info().outputPath("personal-rated.png"), fullPage: true });
});
test("a saved rating is isolated when switching accounts", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 0); await rate(page, "Mi puntuación", "4.5"); await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Abrir configuración", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
  await login(page, "B"); await expect(page.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true })).toHaveCount(0);
  await open(page, 0); await expect(page.getByTestId("personal-average")).toHaveText("Sin puntuar");
});

test("a failed write preserves the saved score and requires refreshing before another save", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 0); await rate(page, "Mi puntuación", "3.5");
  let broken = true;
  await page.route(url => url.pathname === "/rest/v1/rpc/set_personal_rating", route => broken ? route.fulfill({ status: 503, json: { message: "private database diagnostic" } }) : route.continue());
  await page.getByRole("combobox", { name: "Nota: Mi puntuación", exact: true }).selectOption("5");
  await page.getByRole("button", { name: "Guardar nota", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("No pudimos confirmar");
  await expect(page.getByText("private database diagnostic")).toHaveCount(0);
  await expect(page.getByTestId("personal-average")).toHaveText("3,5 / 5");
  await expect(page.getByRole("button", { name: "Guardar nota", exact: true })).toBeDisabled();
  broken = false; await dialog.getByRole("button", { name: "Reintentar colección", exact: true }).click();
  await expect(page.getByRole("button", { name: "Guardar nota", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Guardar nota", exact: true }).click();
  await expect(page.getByTestId("personal-average")).toHaveText("5,0 / 5");
  await expect(page.getByRole("combobox", { name: "Nota: Mi puntuación", exact: true })).toBeFocused();
});

test("removing a first rating resets its selector and disables saving the removed draft", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 0);
  const select = page.getByRole("combobox", { name: "Nota: Mi puntuación", exact: true });
  for (const score of ["4.5", "3.5"]) {
    await rate(page, "Mi puntuación", score);
    await page.getByRole("button", { name: "Quitar nota", exact: true }).click();
    await expect(page.getByTestId("personal-average")).toHaveText("Sin puntuar");
    await expect(select).toHaveValue("");
    await expect(page.getByRole("button", { name: "Guardar nota", exact: true })).toBeDisabled();
    await expect(select).toBeFocused();
  }
  const rows = await admin.from("ratings").select("id").eq("title_id", fixtures[0].registration.id);
  expect(rows.error).toBeNull(); expect(rows.data).toEqual([]);
});

test("a stale tab cannot return a rated title to Por ver", async ({ page, context }) => {
  await catalog(page); await login(page); await open(page, 0);
  const second = await context.newPage();
  await catalog(second); await second.goto("/#descubrir"); await open(second, 0);
  await rate(second, "Mi puntuación", "4.5");
  // The first tab still has the old, unrated snapshot and can submit the stale action.
  await page.getByRole("button", { name: "Añadir a Por ver", exact: true }).click();
  await expect(page.getByTestId("personal-average")).toHaveText("4,5 / 5");
  await expect(page.getByRole("button", { name: "Añadir a Por ver", exact: true })).toBeDisabled();
  const rows = await admin.from("collection_states").select("in_watchlist").eq("title_id", fixtures[0].registration.id).eq("user_id", process.env.ASTRA_AUTH_A_ID!);
  expect(rows.error).toBeNull(); expect(rows.data).toEqual([{ in_watchlist: false }]);
  await page.keyboard.press("Escape"); await navigate(page, "Por ver");
  await expect(page.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true })).toHaveCount(0);
  await second.close();
});
