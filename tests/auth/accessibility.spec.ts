import { test, expect, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { fillSignIn, navigate, tabBar } from "./helpers";
import { qualityCatalog, seedQualityCatalog, type QualityTitle } from "./quality-fixtures";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Local audit only");
const admin = createClient(url, process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
let titles: QualityTitle[] = [];
let listId = "";
test.beforeAll(async () => {
  titles = await seedQualityCatalog(admin, "Accesibilidad");
  listId = crypto.randomUUID();
  expect((await admin.from("lists").insert({ id: listId, owner_id: process.env.ASTRA_AUTH_C_ID!, name: "Lista accesible", description: "Revisión de teclado y pantallas." })).error).toBeNull();
  expect((await admin.from("list_items").insert({ list_id: listId, title_id: titles[0].registration.id })).error).toBeNull();
});
test.afterAll(async () => {
  expect((await admin.from("lists").delete().eq("id", listId)).error).toBeNull();
  expect((await admin.from("titles").delete().in("id", titles.map(row => row.registration.id))).error).toBeNull();
});
async function audit(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready);
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const path = test.info().outputPath(label + "-axe.json");
  await writeFile(path, JSON.stringify({ label, violations: result.violations, incomplete: result.incomplete }, null, 2));
  await test.info().attach(label + "-axe.json", { path, contentType: "application/json" });
  return result.violations.map(rule => ({ surface: label, rule: rule.id, impact: rule.impact,
    nodes: rule.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }));
}
async function login(page: Page) {
  await qualityCatalog(page, titles); await page.goto("/#perfil");
  await fillSignIn(page, process.env.ASTRA_AUTH_C_EMAIL!, process.env.ASTRA_AUTH_C_PASSWORD!);
  await expect(tabBar(page)).toBeVisible();
}
test("access forms have accessible labels, contrast and targets across daytime skies", async ({ page }) => {
  test.setTimeout(90000); await page.emulateMedia({ reducedMotion: "reduce" });
  const issues = [];
  for (const hour of [9, 18, 23]) {
    await page.clock.setFixedTime(new Date(2026, 11, 10, hour, 30));
    for (const view of ["login", "registro", "confirmar-correo"]) {
      await page.goto("/#" + view); await page.reload();
      await expect(page.getByRole("heading", { name: view === "login" ? "Iniciar sesión" : view === "registro" ? "Crear cuenta" : "Confirma tu correo", exact: true })).toBeAttached();
      await expect(page.locator("main")).toHaveAttribute("data-sky-ready", "true");
      await expect(page.locator("main")).toHaveAttribute("data-sky", hour === 9 ? "day" : hour === 18 ? "dusk" : "night");
      issues.push(...await audit(page, view + "-" + hour));
      if (view === "login" || view === "confirmar-correo") await page.screenshot({ path: test.info().outputPath(view + "-" + hour + ".png"), fullPage: true });
    }
  }
  expect(issues).toEqual([]);
});
test("private screens and dialogs meet automated AA checks at phone, tablet and desktop sizes", async ({ page }) => {
  test.setTimeout(180000); await page.emulateMedia({ reducedMotion: "reduce" }); await login(page);
  const widths = test.info().project.name === "desktop" ? [768, 1440] : [320, 393];
  const issues = [];
  for (const theme of ["light", "dark"]) {
    await page.goto("/#configuracion/apariencia");
    const dark = page.getByRole("switch", { name: "Modo oscuro", exact: true });
    if (await dark.isChecked() !== (theme === "dark")) await dark.click();
    await expect(page.locator(".astra")).toHaveAttribute("data-theme", theme);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const view of ["inicio", "listas", "lista/" + listId, "calendario", "descubrir", "perfil", "configuracion", "configuracion/apariencia", "configuracion/accesibilidad", "configuracion/notificaciones", "recomendaciones"]) {
        await page.goto("/#" + view);
        await expect(page.locator(".astra-page-content")).toHaveAttribute("data-view", view);
        await expect(page.locator("#main-content h1").first()).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), view + " overflows at " + width).toBe(true);
        issues.push(...await audit(page, theme + "-" + width + "-" + view.replaceAll("/", "-")));
      }
      await page.goto("/#perfil"); await page.getByRole("button", { name: "Editar perfil", exact: true }).click();
      issues.push(...await audit(page, theme + "-" + width + "-profile-dialog"));
      await page.keyboard.press("Escape");
      await page.goto("/#configuracion");
      const logout = page.getByRole("button", { name: "Cerrar sesión", exact: true });
      await logout.scrollIntoViewIfNeeded();
      const bounds = await logout.boundingBox();
      expect(bounds).not.toBeNull();
      // A pointer must reach the logout control, including above the fixed mobile navigation.
      expect(await logout.evaluate(node => {
        const r = node.getBoundingClientRect(), target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return !!target && node.contains(target);
      }), "Logout is obscured at " + width).toBe(true);
      await page.screenshot({ path: test.info().outputPath("options-" + theme + "-" + width + ".png"), fullPage: true });
    }
  }
  expect(issues).toEqual([]);
});
test("keyboard focus, dialog dismissal and motion preferences remain usable after reload", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); await login(page);
  const trigger = page.getByRole("button", { name: "Editar perfil", exact: true });
  await trigger.focus(); await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Editar perfil básico", exact: true });
  await expect(dialog.getByRole("heading")).toBeFocused();
  for (let index = 0; index < 16; index++) {
    await page.keyboard.press(index % 2 ? "Shift+Tab" : "Tab");
    expect(await dialog.evaluate(node => node.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape"); await expect(trigger).toBeFocused();
  await page.getByRole("button", { name: "Opciones", exact: true }).click();
  await page.getByRole("button", { name: "Accesibilidad", exact: true }).click();
  await page.getByRole("switch", { name: "Reducir movimiento", exact: true }).check();
  await page.reload(); await expect(page.getByRole("switch", { name: "Reducir movimiento", exact: true })).toBeChecked();
  await page.emulateMedia({ reducedMotion: "no-preference" }); await navigate(page, "Inicio");
  expect(await page.evaluate(() => document.getAnimations().some(animation => {
    const timing = animation.effect?.getComputedTiming();
    return timing && Number(timing.duration) > 1 && animation.playState === "running";
  }))).toBe(false);
  await page.reload();
  await expect(page.locator(".astra")).toHaveAttribute("data-reduced-motion", "true");
});
