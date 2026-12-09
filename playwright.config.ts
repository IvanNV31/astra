import { defineConfig, devices } from "@playwright/test";

if (process.env.ASTRA_AUTH_TESTS_LOCAL !== "1") throw new Error("Run Auth E2E via npm run test:auth (local stack only)");
export default defineConfig({
  testDir: "./tests/auth", fullyParallel: false, workers: 1, timeout: 30000,
  expect: { timeout: 10000 }, reporter: "list",
  // Los service workers solo se permiten en pwa.spec.ts para no alterar los mocks de red del resto.
  use: { baseURL: "http://127.0.0.1:4174", trace: "retain-on-failure", serviceWorkers: "block" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" } },
  ],
  webServer: { command: "npm start", url: "http://127.0.0.1:4174", reuseExistingServer: false, timeout: 30000 },
});
