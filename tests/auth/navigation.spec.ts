import { test, expect, type Page } from "@playwright/test";

async function login(page: Page) {
  await page.goto("/#perfil");
  await page.getByLabel("Correo", { exact: true }).fill(process.env.ASTRA_AUTH_A_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.ASTRA_AUTH_A_PASSWORD!);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("region", { name: "Mi perfil" })).toBeVisible();
}
test("review index traps keyboard, closes with Escape and restores its trigger", async ({ page }) => {
  await login(page);
  const trigger = page.getByRole("button", { name: "Vistas", exact: true });
  await trigger.focus(); await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Vistas del wireframe" });
  await expect(dialog.getByRole("heading", { name: "Vistas del wireframe" })).toBeFocused();
  for (let index = 0; index < 16; index++) {
    await page.keyboard.press(index < 8 ? "Tab" : "Shift+Tab");
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape"); await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
});
test("navigation, browser history and overlay dismissal keep destination focus", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Vistas", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Mis listas", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mis listas", exact: true })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("region", { name: "Mi perfil" }).getByRole("heading", { name: "Ana QA", exact: true })).toBeFocused();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Mis listas", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Nueva lista", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Mi perfil" }).getByRole("heading", { name: "Ana QA", exact: true })).toBeFocused();
});
test("five primary destinations remain reachable without horizontal overflow", async ({ page }) => {
  await login(page);
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const nav = page.getByRole("navigation", { name: width <= 700 ? "Navegación móvil" : "Navegación principal", exact: true });
    for (const label of ["Inicio", "Mis listas", "Calendario", "Descubrir", "Perfil"]) {
      const button = nav.getByRole("button", { name: new RegExp(`^${label}`) });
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
