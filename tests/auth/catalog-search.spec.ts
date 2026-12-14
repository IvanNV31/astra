import { test, expect, type Page } from "@playwright/test";
import type { CatalogRequest, CatalogResponse, CatalogTitle } from "../../lib/catalog-client";
import { fillSignIn, logout, navigate } from "./helpers";

async function login(page: Page, label = "A") {
  await page.goto("/#descubrir");
  await fillSignIn(page, process.env[`ASTRA_AUTH_${label}_EMAIL`]!, process.env[`ASTRA_AUTH_${label}_PASSWORD`]!);
  await expect(page.getByRole("heading", { name: "Descubrir", exact: true })).toBeVisible();
}
function fixture(request: CatalogRequest, id = "1"): CatalogTitle {
  return { provider: request.provider, mediaType: request.mediaType, externalId: id, name: `${request.mediaType} ${request.action === "search" ? request.query : "detalle"} ${id}`,
    originalName: null, overview: "Sinopsis de prueba para comprobar la presentación.", posterUrl: null, backdropUrl: null, releaseDate: "2025-01-01", year: 2025,
    genres: ["Drama"], providerScore: 7.5, providerVoteCount: 20, status: null, episodeCount: null, seasonCount: null, runtimeMinutes: 120, seasons: [], sourceUrl: "https://www.themoviedb.org/movie/1" };
}
function payload(request: CatalogRequest, ids = ["1"], hasNextPage = false): CatalogResponse {
  return { data: request.action === "detail" ? { action: "detail", item: fixture(request, request.id) }
    : request.action === "schedule" ? { action: "schedule", id: request.id, status: null, events: [] }
    : request.action === "season" ? { action: "season", id: request.id, season: request.season, episodes: [] } : { action: request.action, items: ids.map(id => fixture(request, id)), page: request.page, hasNextPage },
    meta: { provider: request.provider, language: request.language, cache: "miss", expiresAt: "2026-12-05T00:00:00Z" } };
}
async function mockCatalog(page: Page, handle: (request: CatalogRequest) => Promise<{ status?: number; body: unknown }> | { status?: number; body: unknown }, simulateBrowse = false) {
  await page.route(url => url.pathname === "/functions/v1/catalog", async route => {
    const request = route.request().postDataJSON() as CatalogRequest;
    expect(route.request().headers().authorization?.startsWith("Bearer ")).toBe(true);
    const response = request.action === "discover" && !simulateBrowse ? { body: payload(request, []) } : await handle(request);
    await route.fulfill({ status: response.status ?? 200, json: response.body }).catch(() => { /* Aborted obsolete requests are expected. */ });
  });
}
test("real Auth opens catalog UI; debounce, paging, information, history and collection scope work", async ({ page }) => {
  const calls: CatalogRequest[] = [];
  await mockCatalog(page, request => {
    calls.push(request);
    return { body: payload(request, request.action === "search" && request.mediaType === "movie" ? request.page === 1 ? ["1", "2"] : ["2", "3"] : ["1"], request.action === "search" && request.mediaType === "movie" && request.page === 1) };
  });
  await login(page);
  const input = page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true });
  await input.fill("Du"); await input.fill("Dun"); await input.fill("Dune");
  await expect(page.getByRole("heading", { name: "Resultados cargados (4)", exact: true })).toBeVisible();
  expect(calls.length).toBe(3); expect(calls.every(call => call.action === "search" && call.query === "Dune")).toBe(true);
  await expect(page.locator(".astra-grid .astra-poster-fallback")).toHaveCount(4);
  await page.getByRole("button", { name: "Cargar más resultados", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Resultados cargados (5)", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Resultados cargados (5)", exact: true })).toBeFocused();
  const open = page.getByRole("button", { name: "Ver información de movie Dune 1", exact: true });
  await open.click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "movie detalle 1", exact: true })).toBeVisible();
  await page.keyboard.press("Escape"); await expect(open).toBeFocused();
  await page.getByRole("button", { name: "Limpiar búsqueda de catálogo", exact: true }).click();
  await expect(page.getByText("Búsquedas recientes", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Dune", exact: true }).click();
  await expect(input).toHaveValue("Dune");
  await expect(page.getByRole("heading", { name: "Resultados cargados (4)", exact: true })).toBeVisible();
  const before = calls.length;
  await navigate(page, "Favoritas");
  await page.getByRole("searchbox", { name: "Buscar en tu lista…", exact: true }).fill("Dune");
  await expect(page.getByRole("heading", { name: "No encontramos ese título", exact: true })).toBeVisible();
  expect(calls.length).toBe(before);
});
test("a delayed obsolete query cannot replace the new results", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let waiting = 0;
  await mockCatalog(page, async request => { if (request.action === "search" && request.query === "Anterior") { waiting++; await gate; } return { body: payload(request) }; });
  await login(page);
  const input = page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true });
  await input.fill("Anterior"); await expect.poll(() => waiting).toBe(3);
  await input.fill("Actual");
  await expect(page.getByRole("button", { name: "Ver información de movie Actual 1", exact: true })).toBeVisible();
  release();
  await expect(page.getByRole("button", { name: /Ver información de .*Anterior/ })).toHaveCount(0);
  await expect(input).toHaveValue("Actual");
});
test("partial outage is explicit and only the failed source retries; empty is separate", async ({ page }) => {
  let broken = true;
  const calls: string[] = [];
  await mockCatalog(page, request => {
    calls.push(request.mediaType);
    if (request.mediaType === "anime" && broken) return { status: 503, body: { error: { code: "provider_unavailable", message: "private backend token trace" } } };
    return { body: payload(request, request.action === "search" && request.query === "Sin coincidencias" ? [] : ["1"]) };
  });
  await login(page);
  const input = page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true });
  await input.fill("Historia");
  await expect(page.getByRole("heading", { name: "Resultados cargados (2)", exact: true })).toBeVisible();
  const catalog = page.getByRole("region", { name: "Buscar en el catálogo", exact: true });
  await expect(catalog.getByRole("alert")).toContainText("Animes");
  await expect(page.getByText("private backend token trace")).toHaveCount(0);
  broken = false; await page.getByRole("button", { name: "Reintentar fuentes con error", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Resultados cargados (3)", exact: true })).toBeVisible();
  expect(calls.slice(0, 3).sort()).toEqual(["anime", "movie", "series"]); expect(calls[3]).toBe("anime");
  await input.fill("Sin coincidencias");
  await expect(page.getByRole("heading", { name: "Sin resultados", exact: true })).toBeVisible();
  await expect(catalog.getByRole("alert")).toHaveCount(0);
});
test("catalog history and pending state never transfer to another account", async ({ page }) => {
  await mockCatalog(page, request => ({ body: payload(request) }));
  await login(page);
  const query = "Búsqueda privada de Ana";
  await page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill(query);
  await expect(page.getByRole("heading", { name: "Resultados cargados (3)", exact: true })).toBeVisible();
  await logout(page);
  await page.goto("/#descubrir");
  await login(page, "B");
  await expect(page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true })).toHaveValue("");
  await expect(page.getByText(query, { exact: true })).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).focus();
  await expect(page.getByText("Búsquedas recientes", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(value => JSON.stringify({ ...localStorage, ...sessionStorage }).includes(value), query)).toBe(false);
});

test("opening Descubrir browses real source types and a provider can recover independently", async ({ page }) => {
  const calls: CatalogRequest[] = [];
  let animeDown = true;
  await mockCatalog(page, request => {
    calls.push(request);
    if (request.action === "discover" && request.mediaType === "anime" && animeDown) {
      return { status: 503, body: { error: { code: "provider_unavailable" } } };
    }
    return { body: payload(request) };
  }, true);
  await login(page);
  const catalog = page.getByRole("region", { name: "Buscar en el catálogo", exact: true });
  await expect(catalog.getByRole("heading", { name: "Populares en el catálogo (2)", exact: true })).toBeVisible();
  await expect(catalog.getByRole("alert")).toContainText("Animes");
  animeDown = false;
  await catalog.getByRole("button", { name: "Reintentar fuentes con error", exact: true }).click();
  await expect(catalog.getByRole("heading", { name: "Populares en el catálogo (3)", exact: true })).toBeVisible();
  expect(calls.map(call => call.action)).toEqual(["discover", "discover", "discover", "discover"]);
  expect(calls[3].mediaType).toBe("anime");
  await catalog.getByRole("button", { name: "Animes", exact: true }).click();
  await expect(catalog.getByRole("heading", { name: "Populares en el catálogo (1)", exact: true })).toBeVisible();
  // La búsqueda vive en la cabecera superior, fuera de la región de resultados.
  const query = page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true });
  await query.fill("Historia");
  await expect(catalog.getByRole("button", { name: "Ver información de anime Historia 1", exact: true })).toBeVisible();
  await catalog.getByRole("button", { name: "Restablecer tipo", exact: true }).click();
  await expect(query).toHaveValue("Historia");
  await expect(catalog.getByRole("heading", { name: "Resultados cargados (3)", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Limpiar búsqueda de catálogo", exact: true }).click();
  await expect(catalog.getByRole("heading", { name: "Populares en el catálogo (3)", exact: true })).toBeVisible();
  // Con la búsqueda vacía y enfocada se abre el historial reciente; Escape lo cierra.
  await expect(page.getByText("Búsquedas recientes", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Búsquedas recientes", { exact: true })).toHaveCount(0);
  await catalog.getByRole("button", { name: "Recomendaciones", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Aún faltan notas", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Volver a Descubrir", exact: true }).click();
  await expect(catalog.getByRole("heading", { name: "Populares en el catálogo (3)", exact: true })).toBeVisible();
});
