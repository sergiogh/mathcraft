import { arg, requireDb } from "./cli";
import { createGuardian } from "../src/server/bootstrap";
import { closePool } from "../src/server/db";

requireDb();
const email = arg("email");
if (!email) { console.error("usage: npm run create-guardian -- --email you@example.com [--tz Europe/Madrid]"); process.exit(1); }
createGuardian(email, arg("tz") ?? "Europe/Madrid")
  .then(({ link }) => console.log(`Guardian created. Open this one-time link within 72 hours to set the password:\n${link}`))
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(closePool);
