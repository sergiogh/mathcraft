import { arg, requireDb } from "./cli";
import { resetGuardian } from "../src/server/bootstrap";
import { closePool } from "../src/server/db";

requireDb();
const email = arg("email");
if (!email) { console.error("usage: npm run reset-guardian -- --email you@example.com"); process.exit(1); }
resetGuardian(email)
  .then(({ link }) => console.log(`One-time reset link (72 hours, previous links stop working):\n${link}`))
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(closePool);
