import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

loadEnvConfig(process.cwd());

const chrome = { channel: "chrome" as const };

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global.setup.ts",
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", testMatch: /(public|integration)\.spec/, use: { ...devices["Desktop Chrome"], ...chrome } },
    { name: "mobile", testMatch: /public\.spec/, use: { ...devices["Pixel 7"], ...chrome } },
    { name: "flows", testMatch: /flows\.spec/, use: { ...devices["Desktop Chrome"], ...chrome } },
  ],
  webServer: { command: "pnpm dev", url: "http://localhost:3000", reuseExistingServer: true, timeout: 120_000 },
});
