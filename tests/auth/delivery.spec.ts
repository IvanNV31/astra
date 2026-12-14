// AST-027. Real local Auth, email, PostgREST, RLS and Realtime; upstream payloads are controlled fixtures.
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { createRecommendationBackend } from "../../supabase/functions/_shared/recommendation-backend";
import { createRecommendationHandler } from "../../supabase/functions/_shared/recommendation-handler";
import { rankRecommendations } from "../../supabase/functions/_shared/recommendation-llm";
import { titleKey } from "../../supabase/functions/_shared/recommendation-contract";
import { fillSignIn, navigate, tabBar, logout } from "./helpers";
import { seedQualityCatalog, qualityCatalog, qualityRating, confirmationMessage, type QualityTitle } from "./quality-fixtures";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Local delivery journey only");
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, serviceKey = process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
let titles: QualityTitle[] = [], ownerId: string | undefined;
test.beforeAll(async () => { titles = await seedQualityCatalog(admin, "Entrega"); });
test.afterAll(async () => {
  expect((await admin.from("ratings").delete().eq("user_id", process.env.ASTRA_AUTH_B_ID!).in("title_id", titles.map(row => row.registration.id))).error).toBeNull();
  if (ownerId) expect((await admin.auth.admin.deleteUser(ownerId)).error).toBeNull();
  expect((await admin.from("titles").delete().in("id", titles.map(row => row.registration.id))).error).toBeNull();
});
test("register → search → rate → save → share → compare → recommendations → calendar → PWA", async ({ page, browser, baseURL }) => {
  test.setTimeout(120000);
  await qualityCatalog(page, titles);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12), email = process.env.ASTRA_SIGNUP_PREFIX + suffix + "@example.test";
  const name = "Entrega compartida " + test.info().project.name;
  const member = await admin.from("profiles").select("username").eq("id", process.env.ASTRA_AUTH_B_ID!).single(); expect(member.error).toBeNull();
  await test.step("Register and confirm through the actual local email", async () => {
    await page.goto("/#registro");
    await page.getByLabel("Nombre", { exact: true }).fill("Entrega QA");
    await page.getByLabel("Nombre de usuario", { exact: true }).fill("del_" + suffix);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill("Local-" + randomUUID() + "-A1!");
    await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Confirma tu correo", exact: true })).toBeVisible();
    await page.getByLabel("Código de confirmación", { exact: true }).fill((await confirmationMessage(process.env.ASTRA_MAILPIT_URL!, email)).code);
    await page.getByRole("button", { name: "Confirmar correo", exact: true }).click();
    await expect(tabBar(page)).toBeVisible();
    const profile = await admin.from("profiles").select("id").eq("username", "del_" + suffix).single(); expect(profile.error).toBeNull(); ownerId = profile.data!.id;
    await page.reload(); await expect(tabBar(page)).toBeVisible();
  });
  await test.step("Search and persist three ratings using the keyboard, then save Por ver", async () => {
    for (const [index, score] of [3, 4.5, 5].entries()) {
      await navigate(page, "Descubrir"); await page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("Entrega");
      await page.getByRole("button", { name: "Ver información de " + titles[index].item.name, exact: true }).click();
      await qualityRating(page, score);
      await page.keyboard.press("Escape"); await expect(page.locator("dialog.astra-detail")).toHaveCount(0);
    }
    const saved = await admin.from("ratings").select("score").eq("user_id", ownerId!).order("score");
    expect(saved.error).toBeNull(); expect(saved.data).toEqual([{ score: 3 }, { score: 4.5 }, { score: 5 }]);
    await page.getByRole("button", { name: "Añadir a Por ver: " + titles[3].item.name, exact: true }).click();
    await expect(page.getByRole("button", { name: "Quitar de Por ver: " + titles[3].item.name, exact: true })).toHaveAttribute("aria-pressed", "true");
  });
  await test.step("Create a list, select its content and invite a second account", async () => {
    await navigate(page, "Listas"); await page.getByRole("button", { name: "Nueva lista", exact: true }).first().click();
    await page.getByLabel("Nombre de la lista", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Seleccionar títulos (0)", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("Entrega");
    await dialog.getByRole("button", { name: "Seleccionar " + titles[0].item.name, exact: true }).click();
    await dialog.getByRole("button", { name: "Volver al formulario", exact: true }).click();
    await dialog.getByRole("button", { name: "Crear lista", exact: true }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Compartir y gestionar acceso", exact: true }).click();
    await dialog.getByRole("textbox", { name: "@usuario", exact: true }).fill("@" + member.data!.username);
    await dialog.getByRole("combobox", { name: "Acceso", exact: true }).selectOption("editor");
    await dialog.getByRole("button", { name: "Enviar invitación", exact: true }).click();
    await expect(dialog.getByText("Invitación pendiente", { exact: true })).toBeVisible(); await page.keyboard.press("Escape");
  });
  await test.step("Accept from an independent browser session and compare real notes", async () => {
    const context = await browser.newContext({ baseURL, viewport: page.viewportSize()!, serviceWorkers: "block" });
    try {
      const other = await context.newPage(); await qualityCatalog(other, titles); await other.goto("/#listas");
      await fillSignIn(other, process.env.ASTRA_AUTH_B_EMAIL!, process.env.ASTRA_AUTH_B_PASSWORD!);
      const inbox = other.getByRole("region", { name: "Invitaciones pendientes", exact: true });
      await inbox.getByRole("button", { name: "Aceptar " + name, exact: true }).click();
      await other.getByRole("region", { name: "Compartidas conmigo", exact: true }).getByRole("button", { name: new RegExp("^" + name) }).click();
      await other.getByRole("button", { name: new RegExp("^Ver ficha de " + titles[0].item.name) }).click();
      await qualityRating(other, 2); await other.keyboard.press("Escape");
      const comparison = page.getByRole("region", { name, exact: true });
      await comparison.getByRole("button", { name: new RegExp("^Notas de la lista: " + titles[0].item.name) }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText("★ 2,5", { exact: true })).toBeVisible();
      await expect(dialog.getByText("Entre 2,0 y 3,0 · 2 de 2 puntuaron", { exact: true })).toBeVisible();
      await page.screenshot({ path: test.info().outputPath("delivery-comparison.png"), fullPage: false });
      await page.keyboard.press("Escape");
    } finally { await context.close(); }
  });
  await test.step("Run the recommendation handler against JWT-bound history with a deterministic LLM", async () => {
    const backend = createRecommendationBackend({ url, publicKey, serviceKey });
    let calls = 0;
    const handler = createRecommendationHandler({ backend: { ...backend, discover: async request => titles.filter(row => row.item.mediaType === request.mediaType).map(row => row.item) },
      rank: rankRecommendations, llm: { apiKey: "fixture-only", fetcher: async (_url, init) => {
        calls++;
        const prompt = JSON.parse(JSON.parse(String(init!.body)).contents[0].parts[0].text);
        expect(prompt.history.map((row: { score: number }) => row.score).sort()).toEqual([3, 4.5, 5]);
        return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ recommendations: [{
          key: titleKey(titles[3].item), explanation: "Comparte el drama de las historias que puntuaste mejor.", basedOn: [titleKey(titles[2].item)],
        }] }) }] } }] });
      } } });
    await page.route("**/functions/v1/recommendations", async route => {
      const response = await handler(new Request(url + "/functions/v1/recommendations", { method: "POST", headers: route.request().headers(), body: route.request().postData() }));
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
    });
    await navigate(page, "Descubrir"); await page.getByRole("button", { name: "Recomendaciones", exact: true }).click();
    await page.getByRole("button", { name: "Generar recomendaciones", exact: true }).click();
    await expect(page.getByText("Comparte el drama de las historias que puntuaste mejor.", { exact: true })).toBeVisible(); expect(calls).toBe(1);
    await page.getByRole("button", { name: "Ver información de " + titles[3].item.name, exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: titles[3].item.name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape"); await page.getByRole("button", { name: "Otra selección", exact: true }).click();
    await expect.poll(() => calls).toBe(2);
    await page.screenshot({ path: test.info().outputPath("delivery-recommendations.png"), fullPage: true });
  });
  await test.step("Follow a series, open its calendar event, check installation and reload", async () => {
    await navigate(page, "Descubrir"); await page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("Serie seguida");
    await page.getByRole("button", { name: "Ver información de " + titles[4].item.name, exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Viendo", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Viendo", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape"); await navigate(page, "Calendario");
    await page.getByRole("button", { name: new RegExp("^Ver ficha de " + titles[4].item.name + " ·") }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: titles[4].item.name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape"); await navigate(page, "Perfil"); await page.getByRole("button", { name: "Opciones", exact: true }).click();
    await page.getByRole("button", { name: "Instalar la app", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Android", exact: true })).toBeVisible();
    expect((await (await page.request.get("/manifest.webmanifest")).json()).display).toBe("standalone");
    await page.getByRole("button", { name: "Volver a opciones", exact: true }).click();
    await expect(page.getByLabel("Nombre", { exact: true })).toBeVisible(); await page.reload(); await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Entrega QA");
    expect((await admin.from("collection_states").select("in_watchlist").eq("user_id", ownerId!).eq("title_id", titles[3].registration.id).single()).data?.in_watchlist).toBe(true);
    await logout(page);
  });
});
