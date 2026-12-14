import { test, expect, type Page } from "@playwright/test";
import { fillSignIn, tabBar } from "./helpers";

async function login(page: Page) {
  await page.goto("/#perfil");
  await fillSignIn(page, process.env.ASTRA_AUTH_A_EMAIL!, process.env.ASTRA_AUTH_A_PASSWORD!);
  await expect(page.getByRole("region", { name: "Mi perfil" })).toBeVisible();
  // Al montar la vista, la app lleva el foco a su h1 en el siguiente fotograma.
  await expect(page.locator("#main-content h1")).toBeFocused();
}
test("dialogs trap keyboard, close with Escape and restore their trigger", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("button", { name: "Vistas", exact: true })).toHaveCount(0);
  const trigger = page.getByRole("button", { name: "Editar perfil", exact: true });
  await trigger.focus(); await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Editar perfil básico" });
  await expect(dialog.getByRole("heading", { name: "Editar perfil básico" })).toBeFocused();
  for (let index = 0; index < 16; index++) {
    await page.keyboard.press(index < 8 ? "Tab" : "Shift+Tab");
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape"); await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
});
test("navigation, browser history and overlay dismissal keep destination focus", async ({ page }) => {
  await login(page);
  await tabBar(page).getByRole("button", { name: "Listas", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tus listas", exact: true })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("region", { name: "Mi perfil" }).getByRole("heading", { name: "Ana QA", exact: true })).toBeFocused();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Tus listas", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Nueva lista", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Mi perfil" }).getByRole("heading", { name: "Ana QA", exact: true })).toBeFocused();
});
test("five primary destinations remain reachable without horizontal overflow", async ({ page }) => {
  await login(page);
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const label of ["Inicio", "Listas", "Calendario", "Descubrir", "Perfil"]) {
      const button = tabBar(page).getByRole("button", { name: label, exact: true });
      await button.click(); await expect(button).toHaveAttribute("aria-current", "page");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
});
test("shared loading state blocks private UI while real Auth is delayed", async ({ page }) => {
  await login(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(url => url.pathname === "/auth/v1/user", async route => { await gate; await route.continue(); });
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Comprobando tu sesión" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Mi perfil" })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("session-loading.png"), fullPage: true });
  release(); await expect(page.getByRole("region", { name: "Mi perfil" })).toBeVisible();
});
