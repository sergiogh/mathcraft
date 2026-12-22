import { defineConfig } from "vitest/config";
import path from "node:path";

const alias = { "@": path.resolve(__dirname, "src"), "@app": path.resolve(__dirname, "app"), "server-only": path.resolve(__dirname, "tests/stubs/empty.ts") };
const TEST_DB = process.env.DATABASE_URL_TEST ?? "postgres://mathquest:mathquest@localhost:5433/mathquest_test";

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"], environment: "node" } },
      { resolve: { alias }, test: { name: "property", include: ["tests/property/**/*.test.ts"], environment: "node", testTimeout: 120000 } },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          fileParallelism: false,
          testTimeout: 30000,
          hookTimeout: 60000,
          globalSetup: ["tests/integration/global-setup.ts"],
          env: { DATABASE_URL: TEST_DB, DATABASE_URL_TEST: TEST_DB, APP_URL: "http://localhost:3000", CRON_SECRET: "test-cron-secret" },
        },
      },
    ],
  },
});
