// AST-053: read-only public HTTPS smoke. No mocked providers or production account writes.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
const base = new URL(process.argv[2] ?? "");
if (base.protocol !== "https:" || base.pathname !== "/" || base.search || base.hash) throw new Error("Indica el origen HTTPS publicado, sin ruta.");
const expected = process.argv[3];
if (!/^[a-f0-9]{40}$/.test(expected ?? "")) throw new Error("Indica el SHA completo que debe estar publicado.");
const reportDir = new URL("../reports/deployment/", import.meta.url);
await mkdir(reportDir, { recursive: true });
const results = [];
async function resource(route) {
  const response = await fetch(new URL(route, base), { redirect: "manual", signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, route + ": debe ser público y responder 200");
  results.push({ path: route, status: response.status, cacheControl: response.headers.get("cache-control"), contentType: response.headers.get("content-type") });
  return response;
}
const release = await (await resource("/release.json")).json();
assert.equal(release.commit, expected);
assert.equal(release.supabaseProject, "fwsbpmswvlgvqaccfisc");
const html = await (await resource("/")).text();
assert.match(html, /<html/);
const worker = await resource("/sw.js");
assert.match(worker.headers.get("cache-control") ?? "", /no-store/);
assert.equal(worker.headers.get("service-worker-allowed"), "/");
assert.doesNotMatch(await worker.text(), /__ASTRA_/);
const manifestResponse = await resource("/manifest.webmanifest");
assert.match(manifestResponse.headers.get("content-type") ?? "", /application\/manifest\+json/);
const manifest = await manifestResponse.json();
assert.equal(manifest.display, "standalone");
assert.equal(new URL(manifest.start_url, base).origin, base.origin);
assert.equal(manifest.start_url, "/#inicio");
assert.equal(manifest.scope, "/");
for (const icon of manifest.icons) await resource(icon.src);
const missing = await fetch(new URL("/astra-missing-asset.js", base), { signal: AbortSignal.timeout(20000) });
assert.equal(missing.status, 404, "Un recurso inexistente no debe devolver HTML con 200.");
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(base.href, { waitUntil: "networkidle" });
  await page.getByLabel("Email", { exact: true }).waitFor();
  await page.getByLabel("Contraseña", { exact: true }).waitFor();
  const pwa = await page.evaluate(async () => {
    const registration = await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => setTimeout(() => reject(new Error("Service worker no activado")), 20000))]);
    return { secure: isSecureContext, script: registration.active?.scriptURL, scope: registration.scope };
  });
  assert.equal(pwa.secure, true);
  assert.equal(pwa.script, new URL("/sw.js", base).href);
  await page.screenshot({ path: new URL("desktop.png", reportDir).pathname, fullPage: true });
  await page.goto(new URL("/#registro", base).href);
  await page.getByLabel("Nombre de usuario", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: new URL("mobile-registration.png", reportDir).pathname, fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "Sin desbordamiento horizontal móvil.");
  await context.setOffline(true);
  await page.goto(base.href);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByLabel("Email", { exact: true }).waitFor();
  await context.setOffline(false);
  assert.deepEqual(errors, []);
  const report = { url: base.origin, checkedAt: new Date().toISOString(), release, resources: results, pwa, offlineShell: true,
    limitations: "Sin sesión: no acredita registro/email, datos privados, Gemini real ni instalación física." };
  await writeFile(new URL("public-smoke.json", reportDir), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
  await context.close();
} finally { await browser.close(); }
