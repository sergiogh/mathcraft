import { defineConfig, devices } from "@playwright/test";

const DB = process.env.DATABASE_URL_E2E ?? "postgres://mathquest:mathquest@localhost:5433/mathquest_e2e";
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "ipad", use: { ...devices["iPad (gen 7) landscape"], browserName: "webkit" }, testMatch: /player|flows/ },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { DATABASE_URL: DB, APP_URL: `http://localhost:${PORT}`, E2E_TEST_HOOKS: "1", NEXT_PUBLIC_ENABLE_SW: "1", CRON_SECRET: "e2e-cron", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
