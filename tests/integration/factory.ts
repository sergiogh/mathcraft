import { createGuardian } from "@/server/bootstrap";
import { withTx } from "@/server/tx";
import { createSetupToken, consumeSetupToken } from "@/server/tokens";
import { createSession } from "@/server/auth";
import { pool } from "@/server/db";
import { tokenFromLink } from "./helpers";

let n = 0;
export const PASSWORD = "correct horse 42";

/** Family with a guardian and one student, both with passwords and live sessions. */
export async function family(tag = `f${++n}`) {
  const g = await createGuardian(`guardian.${tag}@example.test`);
  await withTx((c) => consumeSetupToken(c, tokenFromLink(g.link), PASSWORD));
  const student = await addStudent(g.familyId, `student.${tag}@example.test`, `Kid${n}`);
  const guardianCookie = await createSession(pool(), g.userId, null);
  return { familyId: g.familyId, guardianId: g.userId, guardianEmail: `guardian.${tag}@example.test`, guardianCookie, ...student };
}

export async function addStudent(familyId: string, email: string, alias: string) {
  return withTx(async (c) => {
    const p = await c.query<{ id: string }>("INSERT INTO profiles(family_id, alias) VALUES ($1, $2) RETURNING id", [familyId, alias]);
    const profileId = p.rows[0]!.id;
    await c.query("INSERT INTO profile_settings(profile_id) VALUES ($1)", [profileId]);
    const u = await c.query<{ id: string }>("INSERT INTO users(email, role, family_id, profile_id) VALUES ($1, 'student', $2, $3) RETURNING id", [email, familyId, profileId]);
    const studentId = u.rows[0]!.id;
    await consumeSetupToken(c, await createSetupToken(c, studentId, "setup"), PASSWORD);
    const studentCookie = await createSession(c, studentId, null);
    return { profileId, studentId, studentEmail: email, studentCookie };
  });
}
