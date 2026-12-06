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
    await route.fulfill({ json: { data: request.action === "detail" ? { action: "detail", ...match } : { action: request.action, items: fixtures.filter(value => value.item.mediaType === request.mediaType).map(value => value.item), page: request.page, hasNextPage: false }, meta: { provider: request.provider, language: request.language, cache: "miss", expiresAt: "2026-12-05T00:00:00Z" } } });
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

test("Por ver and Favoritas persist after reload, update cards and stay private", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 0);
  await page.getByRole("button", { name: "Añadir a Favoritas", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quitar de Favoritas", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Añadir a Por ver", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quitar de Por ver", exact: true })).toBeEnabled();
  await page.keyboard.press("Escape"); await navigate(page, "Por ver");
  await page.reload();
  const heart = page.getByRole("button", { name: "Quitar de Favoritas: Árbol de prueba", exact: true });
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("navigation", { name: "Listas de la colección" }).getByRole("button", { name: "1 Por ver", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Quitar de Por ver: Árbol de prueba", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Aún no hay títulos aquí" })).toBeVisible();
  await page.getByRole("button", { name: "Abrir configuración", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).first().click();
  await login(page, "B"); await navigate(page, "Favoritas");
  await expect(page.getByRole("heading", { name: "Aún no hay títulos aquí" })).toBeVisible();
  await open(page, 0);
  await expect(page.getByRole("button", { name: "Añadir a Favoritas", exact: true })).toBeEnabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Abrir configuración", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).first().click();
  await login(page); await navigate(page, "Favoritas");
  await expect(heart).toBeEnabled();
  await heart.click();
  await expect(page.getByRole("heading", { name: "Aún no hay títulos aquí" })).toBeVisible();
});

test("Viendo and calendar share real following independently of Por ver and rating", async ({ page }) => {
  await catalog(page); await login(page); await open(page, 1);
  await page.getByRole("button", { name: "Añadir a Por ver", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quitar de Por ver", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Seguir para calendario", exact: true }).click();
  await expect(page.getByRole("button", { name: "Dejar de seguir para calendario", exact: true })).toBeEnabled();
  await rate(page, "Temporada uno", "4.5");
  await expect(page.getByRole("button", { name: "Añadir a Por ver", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape"); await navigate(page, "Viendo");
  await page.reload();
  await expect(page.getByRole("button", { name: "Ver ficha de Serie de prueba", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver calendario", exact: true }).click();
  const followed = page.getByRole("region", { name: "Títulos seguidos", exact: true });
  await expect(followed.getByRole("button", { name: "Ver ficha de Serie de prueba", exact: true })).toBeVisible();
  await followed.getByRole("button", { name: "1 de enero de 2025", exact: true }).click();
  await expect(page.getByRole("button", { name: "1 de enero de 2025, con estreno", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: test.info().outputPath("calendario-seguimiento.png"), fullPage: true });
  await page.getByRole("button", { name: "Ver Viendo", exact: true }).click();
  await page.getByRole("button", { name: "Dejar de seguir", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Aún no hay títulos aquí" })).toBeVisible();
  await page.getByRole("button", { name: "Ver calendario", exact: true }).click();
  await expect(followed.getByRole("heading", { name: "Aún no sigues títulos" })).toBeVisible();
  await navigate(page, "Inicio");
  await expect(page.getByRole("button", { name: "Ver ficha de Serie de prueba", exact: true })).toBeVisible();
});

test("Mis listas shows only active sharing and owner edits survive reload and refresh", async ({ page, context }) => {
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
    const readerContext = await context.browser()!.newContext({ baseURL: "http://127.0.0.1:4174", viewport: page.viewportSize()! });
    try {
      const readerPage = await readerContext.newPage(); await login(readerPage, "B"); await navigate(readerPage, "Mis listas");
      const shared = readerPage.getByRole("region", { name: "Compartidas conmigo", exact: true });
      await expect(shared.getByText("Todavía no tienes listas compartidas.")).toBeVisible();
      const readerClient = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
      expect((await readerClient.auth.signInWithPassword({ email: process.env.ASTRA_AUTH_B_EMAIL!, password: process.env.ASTRA_AUTH_B_PASSWORD! })).error).toBeNull();
      expect((await readerClient.from("list_members").update({ status: "active" }).eq("list_id", listId).eq("user_id", reader)).error).toBeNull();
      await readerPage.getByRole("button", { name: "Actualizar listas", exact: true }).click();
      await expect(shared.getByRole("button", { name: `${oldName} 1 título · Edición` })).toBeVisible();
      await expect(shared.getByText(hiddenName, { exact: true })).toHaveCount(0);
      await readerPage.screenshot({ path: test.info().outputPath("listas-compartidas.png"), fullPage: true });
      await shared.getByRole("button", { name: `${oldName} 1 título · Edición` }).click();
      await expect(readerPage.getByRole("button", { name: "Editar lista", exact: true })).toHaveCount(0);
      const denied = await readerClient.from("lists").update({ name: "Cambio sin permiso" }).eq("id", listId).select("id");
      expect(denied.error).toBeNull(); expect(denied.data).toEqual([]);

      await login(page); await page.goto(`/#lista/${listId}`);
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
      await navigate(readerPage, "Mis listas");
      await expect(shared.getByRole("button", { name: `${newName} 1 título · Edición` })).toBeVisible();
      await readerPage.goto(`/#lista/${hiddenId}`);
      await expect(readerPage.getByRole("heading", { name: "Lista no disponible" })).toBeVisible();
      await expect(readerPage.getByText(hiddenName, { exact: true })).toHaveCount(0);
    } finally { await readerContext.close(); }
  } finally {
    expect((await admin.from("lists").delete().in("id", [listId, hiddenId])).error).toBeNull();
  }
});

// AST-023/024/028: provider responses are fixtures; all account/list writes use local RLS.
test("list draft selection and adding/removing titles preserve personal ratings", async ({ page }) => {
  await catalog(page); await login(page);
  await navigate(page, "Mis listas"); await page.getByRole("button", { name: "Nueva lista", exact: true }).click();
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
  await expect(page.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true })).toBeVisible();
  const listHash = new URL(page.url()).hash;
  const listId = listHash.slice("#lista/".length);
  await page.getByRole("button", { name: "Añadir títulos", exact: true }).click();
  await dialog.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("prueba");
  await dialog.getByRole("button", { name: "Seleccionar Serie de prueba", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Quitar selección de Serie de prueba", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Añadir títulos", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true }).click();
  await rate(page, "Mi puntuación", "4.5"); await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Quitar de la lista: Árbol de prueba", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true })).toHaveCount(0);
  const score = await admin.from("ratings").select("score").eq("user_id", process.env.ASTRA_AUTH_A_ID!).eq("title_id", fixtures[0].registration.id);
  expect(score.data).toEqual([{ score: 4.5 }]);
  await page.reload(); await expect(page.getByRole("button", { name: "Ver ficha de Serie de prueba", exact: true })).toBeVisible();
  expect((await admin.from("list_items").select("title_id").eq("list_id", listId)).data).toEqual([{ title_id: fixtures[1].registration.id }]);
  await page.screenshot({ path: test.info().outputPath("list-selection.png"), fullPage: true });
});

test("save in multiple real lists recovers a failed mutation without a phantom selection", async ({ page }) => {
  await catalog(page); await login(page);
  const names = [`Picker uno ${test.info().project.name}`, `Picker dos ${test.info().project.name}`];
  for (const name of names) expect((await admin.from("lists").insert({ owner_id: process.env.ASTRA_AUTH_A_ID!, name })).error).toBeNull();
  await navigate(page, "Mis listas"); await open(page, 0);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: names[0], exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Lista actualizada" })).toBeVisible();
  let broken = true;
  await page.route(url => url.pathname === "/rest/v1/rpc/set_list_item", route => broken ? route.fulfill({ status: 503, json: { message: "private SQL detail" } }) : route.continue());
  await dialog.getByRole("checkbox", { name: names[1], exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("No pudimos confirmar");
  await expect(dialog.getByRole("checkbox", { name: names[1], exact: true })).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: names[0], exact: true })).toBeChecked();
  await expect(page.getByText("private SQL detail")).toHaveCount(0);
  broken = false; await dialog.getByRole("button", { name: "Reintentar colección", exact: true }).click();
  await dialog.getByRole("checkbox", { name: names[1], exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Lista actualizada" })).toBeVisible();
  await page.reload(); await open(page, 0);
  for (const name of names) await expect(dialog.getByRole("checkbox", { name, exact: true })).toBeChecked();
  await dialog.getByRole("checkbox", { name: names[0], exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Lista actualizada" })).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: names[0], exact: true })).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: names[1], exact: true })).toBeChecked();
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
  const context = await browser.newContext({ baseURL: "http://127.0.0.1:4174", viewport: page.viewportSize()! });
  try {
    const other = await context.newPage(); await catalog(other); await login(other, "B"); await navigate(other, "Mis listas");
    const inbox = other.getByRole("region", { name: "Invitaciones pendientes", exact: true });
    await expect(inbox.getByText(name, { exact: true })).toBeVisible();
    await other.screenshot({ path: test.info().outputPath("list-invitation.png"), fullPage: true });
    await inbox.getByRole("button", { name: `Aceptar ${name}`, exact: true }).click();
    await expect(inbox.getByText(name, { exact: true })).toHaveCount(0);
    await other.goto(`/#lista/${listId}`); await expect(other.getByRole("button", { name: "Añadir títulos", exact: true })).toBeVisible();
    await other.getByRole("button", { name: "Añadir títulos", exact: true }).click();
    await other.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("prueba");
    await other.getByRole("button", { name: "Seleccionar Árbol de prueba", exact: true }).click();
    await expect(other.getByRole("button", { name: "Quitar selección de Árbol de prueba", exact: true })).toHaveAttribute("aria-pressed", "true");
    await other.keyboard.press("Escape");
    await other.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true }).click();
    await expect(other.getByRole("checkbox", { name: `${name} · Edición`, exact: true })).toBeChecked();
    await other.keyboard.press("Escape");
    await page.keyboard.press("Escape"); await page.reload();
    await expect(page.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Compartir y gestionar acceso", exact: true }).click();
    await dialog.getByRole("combobox", { name: `Acceso de @${member.data!.username}`, exact: true }).selectOption("viewer");
    await expect(dialog.getByRole("status").filter({ hasText: "Permiso actualizado" })).toBeVisible();
    await other.reload(); await expect(other.getByRole("button", { name: "Añadir títulos", exact: true })).toHaveCount(0);
    await other.getByRole("button", { name: "Ver ficha de Árbol de prueba", exact: true }).click();
    await expect(other.getByRole("checkbox", { name: `${name} · Lectura`, exact: true })).toBeChecked();
    await expect(other.getByRole("checkbox", { name: `${name} · Lectura`, exact: true })).toBeDisabled();
    await other.keyboard.press("Escape");
    await dialog.getByRole("button", { name: `Retirar acceso a @${member.data!.username}`, exact: true }).click();
    await expect(dialog.getByText(`@${member.data!.username}`, { exact: true })).toHaveCount(0);
    await other.reload(); await expect(other.getByRole("heading", { name: "Esta lista no está disponible", exact: true })).toBeVisible();
  } finally { await context.close(); }
});

test("pending invitations can be rejected from Mis listas without opening the list", async ({ page }) => {
  const name = `Rechazar QA ${test.info().project.name}`;
  const list = await admin.from("lists").insert({ owner_id: process.env.ASTRA_AUTH_B_ID!, name }).select("id").single(); expect(list.error).toBeNull();
  expect((await admin.from("list_members").insert({ list_id: list.data!.id, user_id: process.env.ASTRA_AUTH_A_ID!, role: "viewer" })).error).toBeNull();
  await login(page); await navigate(page, "Mis listas");
  const inbox = page.getByRole("region", { name: "Invitaciones pendientes", exact: true });
  await inbox.getByRole("button", { name: `Rechazar ${name}`, exact: true }).click();
  await expect(inbox.getByText(name, { exact: true })).toHaveCount(0);
  expect((await admin.from("list_members").select("user_id").eq("list_id", list.data!.id)).data).toEqual([]);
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
    await login(page); await navigate(page, "Mis listas");
    await page.getByRole("button", { name: `Aceptar ${name}`, exact: true }).click();
    await expect(page.getByRole("region", { name: "Mi colección real", exact: true }).getByRole("alert")).toContainText("5 participantes activos");
    await page.getByRole("button", { name: "Reintentar colección", exact: true }).click();
    await expect(page.getByRole("button", { name: `Aceptar ${name}`, exact: true })).toBeEnabled();
    expect((await admin.from("list_members").select("status").eq("list_id", listId).eq("user_id", process.env.ASTRA_AUTH_A_ID!)).data).toEqual([{ status: "invited" }]);
  } finally {
    if (listId) expect((await admin.from("lists").delete().eq("id", listId)).error).toBeNull();
    for (const id of extras) expect((await admin.auth.admin.deleteUser(id)).error).toBeNull();
  }
});

test("Descubrir cards save to Por ver and recommendations use saved notes", async ({ page }) => {
  await catalog(page); await login(page); await navigate(page, "Descubrir");
  const discovery = page.getByRole("region", { name: "Buscar en el catálogo", exact: true });
  const save = discovery.getByRole("button", { name: "Añadir a Por ver: Árbol de prueba", exact: true });
  await save.click();
  await expect(discovery.getByRole("button", { name: "Quitar de Por ver: Árbol de prueba", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(discovery.getByRole("button", { name: "Quitar de Por ver: Árbol de prueba", exact: true })).toBeVisible();
  await open(page, 0); await rate(page, "Mi puntuación", "4.5"); await page.keyboard.press("Escape");
  const reference = fixtures[0].item;
  const candidate = { ...reference, externalId: String(Number(reference.externalId) + 40), name: "Otra película popular" };
  await page.route(url => url.pathname === "/functions/v1/catalog", async route => {
    const request = route.request().postDataJSON();
    if (request.action !== "discover" || request.mediaType !== "movie") { await route.fallback(); return; }
    await route.fulfill({ json: { data: { action: "discover", items: [reference, candidate], page: request.page, hasNextPage: false },
      meta: { provider: request.provider, language: request.language, cache: "hit", expiresAt: "2026-12-07T00:00:00Z" } } });
  });
  await discovery.getByRole("button", { name: "Recomendaciones", exact: true }).click();
  const recommendations = page.getByRole("region", { name: "Recomendaciones", exact: true });
  await expect(recommendations.getByRole("button", { name: "Ver información de Otra película popular", exact: true })).toBeVisible();
  await expect(recommendations.getByRole("button", { name: "Ver información de Árbol de prueba", exact: true })).toHaveCount(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: test.info().outputPath("recomendaciones-por-tipo.png"), fullPage: true });
});
