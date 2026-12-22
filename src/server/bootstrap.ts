import "server-only";
import { withTx } from "./tx";
import { createSetupToken } from "./tokens";
import { emailSchema } from "./auth";
import { isValidTimeZone } from "@/engine/time";

export const setupLink = (token: string) => `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/setup#${token}`;

/** CLI: create a family and its guardian, return the one-time setup link. */
export async function createGuardian(emailRaw: string, tz = "Europe/Madrid"): Promise<{ link: string; familyId: string; userId: string }> {
  const email = emailSchema.parse(emailRaw);
  if (!isValidTimeZone(tz)) throw new Error(`invalid time zone: ${tz}`);
  return withTx(async (c) => {
    const exists = await c.query("SELECT 1 FROM users WHERE email = $1", [email]);
    if (exists.rowCount) throw new Error("a user with this email already exists; use reset-guardian");
    const f = await c.query<{ id: string }>("INSERT INTO families(timezone) VALUES ($1) RETURNING id", [tz]);
    const familyId = f.rows[0]!.id;
    const u = await c.query<{ id: string }>("INSERT INTO users(email, role, family_id) VALUES ($1, 'guardian', $2) RETURNING id", [email, familyId]);
    const userId = u.rows[0]!.id;
    await c.query("INSERT INTO audit_events(family_id, actor_id, action, resource_id) VALUES ($1, NULL, 'guardian.created', $2)", [familyId, userId]);
    return { link: setupLink(await createSetupToken(c, userId, "setup")), familyId, userId };
  });
}

/** CLI: new one-time reset link for an existing guardian. */
export async function resetGuardian(emailRaw: string): Promise<{ link: string }> {
  const email = emailSchema.parse(emailRaw);
  return withTx(async (c) => {
    const u = await c.query<{ id: string; family_id: string }>("SELECT id, family_id FROM users WHERE email = $1 AND role = 'guardian'", [email]);
    const row = u.rows[0];
    if (!row) throw new Error("no guardian with this email");
    await c.query("INSERT INTO audit_events(family_id, actor_id, action, resource_id) VALUES ($1, NULL, 'guardian.reset_link', $2)", [row.family_id, row.id]);
    return { link: setupLink(await createSetupToken(c, row.id, "reset")) };
  });
}
