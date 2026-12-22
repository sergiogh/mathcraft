/** Local development only: two synthetic families with known passwords. Refuses anything that is not a local database. */
import { requireDb } from "./cli";
import { createGuardian } from "../src/server/bootstrap";
import { withTx } from "../src/server/tx";
import { consumeSetupToken, createSetupToken } from "../src/server/tokens";
import { closePool } from "../src/server/db";

requireDb();
const host = new URL(process.env.DATABASE_URL!).hostname;
if (process.env.NODE_ENV === "production" || process.env.VERCEL || !["localhost", "127.0.0.1", "::1"].includes(host)) {
  console.error("seed-dev refuses to run outside a local database (production, Vercel or remote host detected).");
  process.exit(1);
}
const PASSWORD = "dev-password-123";
const FAMILIES = [
  { guardian: "guardian.alpha@dev.test", students: [["kid.alpha@dev.test", "Robin"]] },
  { guardian: "guardian.beta@dev.test", students: [["kid.beta@dev.test", "Sky"], ["kid.beta2@dev.test", "River"]] },
];

async function main() {
  for (const f of FAMILIES) {
    const g = await createGuardian(f.guardian);
    await withTx((c) => consumeSetupToken(c, g.link.split("#")[1]!, PASSWORD));
    for (const [email, alias] of f.students) {
      await withTx(async (c) => {
        const p = await c.query<{ id: string }>("INSERT INTO profiles(family_id, alias, avatar_id) VALUES ($1, $2, 'owl') RETURNING id", [g.familyId, alias]);
        await c.query("INSERT INTO profile_settings(profile_id) VALUES ($1)", [p.rows[0]!.id]);
        const u = await c.query<{ id: string }>("INSERT INTO users(email, role, family_id, profile_id) VALUES ($1, 'student', $2, $3) RETURNING id", [email, g.familyId, p.rows[0]!.id]);
        await consumeSetupToken(c, await createSetupToken(c, u.rows[0]!.id, "setup"), PASSWORD);
      });
    }
  }
  console.log(`Seeded ${FAMILIES.length} synthetic families. Password for every account: ${PASSWORD}`);
  console.log(FAMILIES.flatMap((f) => [f.guardian, ...f.students.map((s) => s[0])]).join("\n"));
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(closePool);
