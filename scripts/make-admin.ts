import { arg, requireDb } from "./cli";
import { query, closePool } from "../src/server/db";

requireDb();
const email = arg("email");
const revoke = process.argv.includes("--revoke");
if (!email) { console.error("usage: npm run make-admin -- --email you@example.com [--revoke]"); process.exit(1); }
query<{ email: string }>("UPDATE users SET is_admin = $2 WHERE email = $1 AND role = 'guardian' RETURNING email", [email.trim().toLowerCase(), !revoke])
  .then((r) => {
    if (!r.length) { console.error("no guardian with this email"); process.exitCode = 1; return; }
    console.log(revoke ? `${r[0]!.email} is no longer the super admin.` : `${r[0]!.email} is now the super admin (open /admin).`);
  })
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(closePool);
