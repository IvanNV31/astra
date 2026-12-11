import { defineConfig, devices } from "@playwright/test";

if (process.env.ASTRA_AUTH_TESTS_LOCAL !== "1") throw new Error("Run Auth E2E via npm run test:auth (local stack only)");
const port = Number(process.env.ASTRA_PORT || 4174);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid Auth E2E port");
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./tests/auth", fullyParallel: false, workers: 1, timeout: 30000,
  expect: { timeout: 10000 },
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }], ["junit", { outputFile: "reports/e2e.xml" }]],
  use: { baseURL, trace: "retain-on-failure", serviceWorkers: "block" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" } },
  ],
  webServer: { command: "npm start", url: baseURL, reuseExistingServer: false, timeout: 30000 },
});
