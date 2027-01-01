/** E2E only: reset the *_e2e database, migrate, and create one family with known passwords. */
import fs from "node:fs";
import pg from "pg";
import { migrate } from "../src/server/migrate";
import { createGuardian } from "../src/server/bootstrap";
import { withTx } from "../src/server/tx";
import { consumeSetupToken, createSetupToken } from "../src/server/tokens";
import { closePool } from "../src/server/db";

const url = process.env.DATABASE_URL!;
if (!url || !new URL(url).pathname.endsWith("_e2e")) throw new Error("e2e-seed refuses any database not named *_e2e");
const PASSWORD = "e2e-password-123";

async function main() {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await c.end();
  await migrate(url);
  const g = await createGuardian("guardian@e2e.test");
  await withTx((c) => consumeSetupToken(c, g.link.split("#")[1]!, PASSWORD));
  const student = await withTx(async (c) => {
    const p = await c.query<{ id: string }>("INSERT INTO profiles(family_id, alias, avatar_id) VALUES ($1, 'Robin', 'compass') RETURNING id", [g.familyId]);
    await c.query("INSERT INTO profile_settings(profile_id) VALUES ($1)", [p.rows[0]!.id]);
    const u = await c.query<{ id: string }>("INSERT INTO users(email, role, family_id, profile_id) VALUES ('student@e2e.test', 'student', $1, $2) RETURNING id", [g.familyId, p.rows[0]!.id]);
    await consumeSetupToken(c, await createSetupToken(c, u.rows[0]!.id, "setup"), PASSWORD);
    return { profileId: p.rows[0]!.id };
  });
  // The guardian is also the super admin; a second student shares scores so races can be tested.
  await withTx(async (c) => {
    await c.query("UPDATE users SET is_admin = true WHERE id = $1", [g.userId]);
    const p = await c.query<{ id: string }>("INSERT INTO profiles(family_id, alias, avatar_id) VALUES ($1, 'Sam', 'rocket') RETURNING id", [g.familyId]);
    await c.query("INSERT INTO profile_settings(profile_id, sharing_opt_in) VALUES ($1, true)", [p.rows[0]!.id]);
    const u = await c.query<{ id: string }>("INSERT INTO users(email, role, family_id, profile_id) VALUES ('rival@e2e.test', 'student', $1, $2) RETURNING id", [g.familyId, p.rows[0]!.id]);
    await consumeSetupToken(c, await createSetupToken(c, u.rows[0]!.id, "setup"), PASSWORD);
  });
  fs.writeFileSync("tests/e2e/.state.json", JSON.stringify({ password: PASSWORD, guardian: "guardian@e2e.test", student: "student@e2e.test", rival: "rival@e2e.test", profileId: student.profileId }));
  await closePool();
}
main().catch((e) => { console.error(e); process.exit(1); });
