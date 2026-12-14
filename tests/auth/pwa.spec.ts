import { test, expect, type Page } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { fillSignIn, navigate } from "./helpers";

// AST-055: la PWA se prueba sobre el build exportado servido en 127.0.0.1 (contexto seguro).
test.use({ serviceWorkers: "allow" });
const swPath = new URL("../../out/sw.js", import.meta.url);
const ready = (page: Page) => page.evaluate(async () => {
  const registration = await navigator.serviceWorker.ready;
  return { scope: registration.scope, active: registration.active?.state };
});
const controlled = (page: Page) => page.waitForFunction(() => !!navigator.serviceWorker.controller);
const version = (page: Page) => page.evaluate(() => new Promise<string>(resolve => {
  const channel = new MessageChannel();
  channel.port1.onmessage = event => resolve(event.data.version);
  navigator.serviceWorker.controller!.postMessage({ type: "GET_VERSION" }, [channel.port2]);
}));

test("manifest and icons make Astra installable; the service worker caches only the public shell", async ({ page, request, baseURL }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: "Astra", display: "standalone", start_url: "/#inicio", scope: "/" });
  for (const icon of manifest.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200);
  expect(manifest.icons.some((icon: { purpose: string; sizes: string }) => icon.purpose === "maskable" && icon.sizes === "512x512")).toBe(true);

  await page.goto("/#login");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  expect((await ready(page)).scope).toBe(baseURL + "/");
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === "activated");
  await page.reload(); await controlled(page);
  await fillSignIn(page, process.env.ASTRA_AUTH_A_EMAIL!, process.env.ASTRA_AUTH_A_PASSWORD!);
  await expect(tabBarReady(page)).toBeVisible();
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const urls: string[] = [];
    for (const key of keys) for (const entry of await (await caches.open(key)).keys()) urls.push(entry.url);
    return { keys, urls };
  });
  expect(cached.keys).toHaveLength(1); expect(cached.keys[0]).toMatch(/^astra-shell-[0-9a-f]{12}$/);
  expect(cached.urls.every(url => url.startsWith(baseURL + "/"))).toBe(true);
  expect(cached.urls.some(url => /supabase|\/rest\/v1|\/auth\/v1|\/functions\/v1|54321/.test(url))).toBe(false);
});
const tabBarReady = (page: Page) => page.getByRole("navigation", { name: "Navegación principal", exact: true });

test("offline state is explicit and the cached shell still opens without a network", async ({ page, context }) => {
  await page.goto("/#login"); await ready(page); await page.reload(); await controlled(page);
  await context.setOffline(true);
  const banner = page.getByRole("status").filter({ hasText: "Sin conexión" });
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("necesitan conexión");
  await page.reload();
  await expect(page.locator(".astra-pwa-banner[data-kind=offline]")).toBeVisible();
  await expect(page.getByText("Astra", { exact: false }).first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("pwa-sin-conexion.png"), fullPage: true });
  await context.setOffline(false);
  await expect(page.locator(".astra-pwa-banner[data-kind=offline]")).toHaveCount(0);
});

test("a new deployment waits for consent, then activates once and removes the old cache", async ({ page }) => {
  await page.goto("/#login"); await ready(page); await page.reload(); await controlled(page);
  const before = await version(page);
  const original = await readFile(swPath, "utf8");
  try {
    // Simula un despliegue nuevo: mismo shell, versión distinta.
    await writeFile(swPath, original.replace(`const VERSION = "${before}";`, `const VERSION = "${before.split("").reverse().join("")}";`));
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); });
    const update = page.getByRole("status").filter({ hasText: "Hay una versión nueva de Astra." });
    await expect(update).toBeVisible();
    expect(await version(page)).toBe(before); // Sin consentimiento sigue la versión anterior.
    await Promise.all([page.waitForEvent("load"), update.getByRole("button", { name: "Actualizar", exact: true }).click()]);
    await controlled(page);
    const after = await version(page);
    expect(after).not.toBe(before);
    expect(await page.evaluate(() => caches.keys())).toEqual([`astra-shell-${after}`]);
    await expect(page.getByRole("status").filter({ hasText: "Hay una versión nueva" })).toHaveCount(0);
  } finally { await writeFile(swPath, original); }
});

test("installation guide offers the browser prompt, manual steps per platform and the installed state", async ({ page }) => {
  await page.goto("/#perfil");
  await fillSignIn(page, process.env.ASTRA_AUTH_A_EMAIL!, process.env.ASTRA_AUTH_A_PASSWORD!);
  await expect(tabBarReady(page)).toBeVisible();
  await navigate(page, "Perfil");
  await page.getByRole("button", { name: "Opciones", exact: true }).click();
  await page.getByRole("button", { name: /^Instalar la app/ }).click();
  const guide = page.getByRole("region", { name: "Instalar la app" });
  await expect(guide).toBeVisible();
  await expect(page.locator("#main-content h1")).toBeFocused();
  const tabs = guide.getByRole("tab");
  await expect(tabs).toHaveText(["iPhone y iPad", "Android", "Escritorio"]);
  const selected = guide.getByRole("tab", { selected: true });
  await selected.focus(); const start = await selected.textContent();
  await page.keyboard.press("ArrowRight");
  await expect(guide.getByRole("tab", { selected: true })).not.toHaveText(start!);
  await guide.getByRole("tab", { name: "iPhone y iPad" }).click();
  await expect(guide.getByRole("tabpanel")).toContainText("Añadir a pantalla de inicio");
  await page.screenshot({ path: test.info().outputPath("pwa-guia-instalacion.png"), fullPage: true });
  // El navegador ofrece su diálogo: Astra lo muestra como botón propio y refleja el resultado.
  await page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {}, userChoice: Promise.resolve({ outcome: "accepted" }) });
    window.dispatchEvent(event);
  });
  await guide.getByRole("button", { name: "Instalar Astra", exact: true }).click();
  await expect(guide.getByRole("status")).toContainText("Astra está instalada.");
});
