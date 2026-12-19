import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3011";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60000,
  expect: { timeout: 12000 },
  forbidOnly: true,
  reporter: "list",
  use: {
    baseURL,
    timezoneId: "Asia/Aden",
    serviceWorkers: "block",
    launchOptions: { executablePath: process.env.E2E_CHROMIUM || undefined },
  },
  webServer: {
    command: "node e2e/server.mjs",
    url: baseURL + "/login",
    reuseExistingServer: false,
    timeout: 300000,
  },
});
