import { expect, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CatalogTitle, CatalogRegistration } from "../../supabase/functions/_shared/catalog-contract";
export type QualityTitle = { item: CatalogTitle; registration: CatalogRegistration };
export async function seedQualityCatalog(admin: SupabaseClient, prefix: string): Promise<QualityTitle[]> {
  const base = 1760000000 + Math.floor(Math.random() * 10000000);
  const result: QualityTitle[] = [];
  for (let index = 0; index < 5; index++) {
    const series = index === 4;
    const item: CatalogTitle = { provider: "tmdb", mediaType: series ? "series" : "movie", externalId: String(base + index),
      name: prefix + " " + (series ? "Serie seguida" : index === 3 ? "Próxima película" : "Historia " + (index + 1)),
      originalName: null, overview: "Catálogo controlado para pruebas; no es una respuesta de proveedor real.", posterUrl: null, backdropUrl: null,
      releaseDate: "2026-12-01", year: 2026, genres: ["Drama"], providerScore: null, providerVoteCount: null, status: series ? "Returning Series" : "Released",
      episodeCount: series ? 8 : null, seasonCount: series ? 2 : null, runtimeMinutes: 90,
      seasons: series ? [1, 2].map(number => ({ externalId: String(base + 100 + number), number, name: "Temporada " + number, episodeCount: 8 })) : [],
      sourceUrl: "https://www.themoviedb.org/" + (series ? "tv/" : "movie/") + (base + index) };
    const registered = await admin.rpc("register_catalog_title", { p_item: item }); expect(registered.error).toBeNull();
    result.push({ item, registration: registered.data });
  }
  return result;
}
export function futureDay() {
  const day = new Date(Date.now() + 3 * 86400000);
  return day.getFullYear() + "-" + String(day.getMonth() + 1).padStart(2, "0") + "-" + String(day.getDate()).padStart(2, "0");
}
export async function qualityCatalog(page: Page, titles: QualityTitle[]) {
  await page.route("**/functions/v1/catalog", async route => {
    const request = route.request().postDataJSON();
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    const match = titles.find(row => row.item.externalId === request.id && row.item.mediaType === request.mediaType);
    const data = request.action === "detail" ? { action: "detail", ...match }
      : request.action === "season" ? { action: "season", id: request.id, season: request.season, episodes: [1, 2, 3].map(number => ({ number, name: "Episodio QA " + number, airDate: "2026-01-01", overview: "Episodio de prueba del proveedor controlado." })) }
      : request.action === "schedule" ? { action: "schedule", id: request.id, status: null,
        events: match?.item.mediaType === "series" ? [{ kind: "episode", date: futureDay(), airingAt: null, season: 2, episode: 1, name: "Capítulo de aceptación" }] : [] }
      : { action: request.action, page: request.page, hasNextPage: false, items: titles.filter(row => row.item.mediaType === request.mediaType
        && row.item.provider === request.provider && (!request.query || row.item.name.toLowerCase().includes(request.query.toLowerCase()))).map(row => row.item) };
    await route.fulfill({ json: { data, meta: { provider: request.provider, language: request.language, cache: "hit", expiresAt: "2099-01-01T00:00:00Z" } } });
  });
}
export async function confirmationMessage(mailpit: string, email: string, previousId = "") {
  if (!["localhost", "127.0.0.1"].includes(new URL(mailpit).hostname)) throw new Error("Local email only");
  let result = { id: "", code: "", text: "" };
  await expect.poll(async () => {
    const list = await (await fetch(mailpit + "/api/v1/messages")).json();
    const message = list.messages.find((item: { ID: string; To: { Address: string }[] }) =>
      item.ID !== previousId && item.To.some(to => to.Address === email));
    if (!message) return false;
    const body = await (await fetch(mailpit + "/api/v1/message/" + message.ID)).json();
    result = { id: message.ID, code: body.Text.match(/\b[0-9]{8}\b/)?.[0] || "", text: body.Text };
    return !!result.code;
  }).toBe(true);
  expect(result.text).not.toContain("/auth/v1/verify");
  return result;
}
export async function qualityRating(page: Page, value: number) {
  const detail = page.locator("dialog.astra-detail");
  const sheet = page.locator("dialog.astra-sheet").filter({ has: page.locator(".astra-rate-sheet") });
  if ((page.viewportSize()?.width ?? 0) < 1024) await detail.getByRole("button", { name: /^Tu valoración:/ }).click();
  const slider = page.getByRole("slider", { name: "Nota: Mi puntuación", exact: true });
  await slider.focus(); await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuenow", "1"); await expect(slider).toBeEnabled();
  for (let score = 1; score < value; score += .5) { await slider.press("ArrowRight"); await expect(slider).toHaveAttribute("aria-valuenow", String(score + .5)); await expect(slider).toBeEnabled(); }
  const save = detail.getByRole("status").filter({ hasText: "Nota guardada" });
  await expect(save).toBeVisible();
  if (await sheet.isVisible()) await sheet.getByRole("button", { name: "Cerrar", exact: true }).click();
}
