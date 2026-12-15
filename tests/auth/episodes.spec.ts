import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { seedQualityCatalog, qualityCatalog, type QualityTitle } from "./quality-fixtures";
import { fillSignIn, pickStars } from "./helpers";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Local episode tests only");
const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
let titles: QualityTitle[] = [];
test.beforeAll(async () => { titles = await seedQualityCatalog(admin, "Episodios QA"); });
test.afterAll(async () => {
  expect((await admin.from("titles").delete().in("id", titles.map(row => row.registration.id))).error).toBeNull();
});
test("episode ratings derive the season mean, survive reload and remain private", async ({ page }) => {
  const title = titles[4];
  await qualityCatalog(page, titles);
  await page.goto("/#descubrir");
  await fillSignIn(page, process.env.ASTRA_AUTH_A_EMAIL!, process.env.ASTRA_AUTH_A_PASSWORD!);
  const mobile = () => (page.viewportSize()?.width ?? 0) < 1024;
  async function open() {
    await page.getByRole("searchbox", { name: "Buscar en el catálogo", exact: true }).fill("Episodios QA");
    await page.getByRole("button", { name: "Ver información de " + title.item.name, exact: true }).click();
    if (mobile()) {
      await page.getByRole("button", { name: /^Tu valoración:/ }).click();
      await page.getByRole("group", { name: "Temporadas" }).getByRole("button", { name: "Temporada 1", exact: true }).click();
      await expect(page.getByRole("button", { name: /^Puntuar E1\b/ })).toBeVisible();
    } else {
      await page.getByRole("button", { name: "Mostrar episodios", exact: true }).first().click();
      await expect(page.getByRole("slider", { name: "Nota: Temporada 1 · E1", exact: true })).toBeVisible();
    }
  }
  // En móvil cada episodio se despliega con su botón «Puntuar» de la hoja, como en el original.
  async function rate(episode: number, score: number) {
    if (mobile()) {
      const toggle = page.getByRole("button", { name: new RegExp(`^Puntuar E${episode}\\b`) });
      if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
    }
    await pickStars(page.getByRole("slider", { name: "Nota: Temporada 1 · E" + episode, exact: true }), score);
    await expect(page.getByRole("status").filter({ hasText: /Nota (guardada|quitada)/ }).last()).toBeVisible();
  }
  await open();
  await rate(1, 4.5);
  await rate(2, 2.5);
  await expect(page.getByTestId("personal-average")).toHaveText("3,5");
  await expect.poll(async () => {
    const result = await admin.from("ratings").select("score").eq("user_id", process.env.ASTRA_AUTH_A_ID!).eq("title_id", title.registration.id);
    expect(result.error).toBeNull(); return result.data;
  }).toEqual([{ score: 3.5 }]);
  await page.reload(); await open();
  await expect(page.getByTestId("personal-average")).toHaveText("3,5");
  if (mobile()) await page.getByRole("button", { name: /^Puntuar E2\b/ }).click();
  await expect(page.getByRole("slider", { name: "Nota: Temporada 1 · E2", exact: true })).toHaveAttribute("aria-valuenow", "2.5");
  const other = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  expect((await other.auth.signInWithPassword({ email: process.env.ASTRA_AUTH_B_EMAIL!, password: process.env.ASTRA_AUTH_B_PASSWORD! })).error).toBeNull();
  expect((await other.from("episode_ratings").select("title_id").eq("title_id", title.registration.id)).data).toEqual([]);
  await other.auth.signOut({ scope: "local" });
  await rate(2, 2.5);
  await expect(page.getByTestId("personal-average")).toHaveText("4,5");
  await rate(1, 4.5);
  await expect(page.getByTestId("personal-average")).toHaveText("-");
  await expect.poll(async () => (await admin.from("episode_ratings").select("score").eq("title_id", title.registration.id)).data).toEqual([]);
});
