import { execSync } from "node:child_process";

export default function setup() {
  const DB = process.env.DATABASE_URL_E2E ?? "postgres://mathquest:mathquest@localhost:5433/mathquest_e2e";
  execSync("npx tsx --conditions=react-server scripts/e2e-seed.ts", { stdio: "inherit", env: { ...process.env, DATABASE_URL: DB, APP_URL: "http://localhost:3100" } });
}
