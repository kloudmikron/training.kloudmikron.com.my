import { defineConfig, devices } from "@playwright/test";

const port = process.env.E2E_PORT ?? "5174";
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  timeout: 30_000,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure" },
  outputDir: ".local/playwright",
  projects: [
    { name: "e2e", testDir: "tests/e2e", use: { ...devices["Desktop Chrome"] } },
    { name: "e2e-mobile", testDir: "tests/e2e", use: { ...devices["Pixel 7"] } },
    { name: "a11y", testDir: "tests/a11y", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: { command: "node scripts/e2e-server.mjs", url: `${baseURL}/api/health`, reuseExistingServer: false, timeout: 120_000 },
});
