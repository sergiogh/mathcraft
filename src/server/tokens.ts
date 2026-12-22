import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Queryable } from "./db";
import { Gone } from "./http";
import { hashPassword } from "./passwords";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: sha256(token) };
}

export const SETUP_TTL_HOURS = 72;
export type SetupPurpose = "setup" | "reset";

/** New one-time link token for a user; any earlier unused token for the user stops working. */
export async function createSetupToken(c: Queryable, userId: string, purpose: SetupPurpose): Promise<string> {
  const { token, hash } = newToken();
  await c.query("UPDATE setup_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL", [userId]);
  await c.query(`INSERT INTO setup_tokens(user_id, token_hash, purpose, expires_at) VALUES ($1, $2, $3, now() + interval '${SETUP_TTL_HOURS} hours')`, [userId, hash, purpose]);
  return token;
}

/** Look up a live token without consuming it. */
export async function peekSetupToken(c: Queryable, token: string): Promise<{ userId: string; purpose: SetupPurpose; email: string; role: string } | null> {
  const r = await c.query(
    `SELECT t.user_id, t.purpose, u.email, u.role FROM setup_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > now() AND u.disabled_at IS NULL`, [sha256(token)]);
  const row = r.rows[0];
  return row ? { userId: row.user_id, purpose: row.purpose, email: row.email, role: row.role } : null;
}

/** Single use: sets the password, burns the token and signs out every existing session of the user. */
export async function consumeSetupToken(c: Queryable, token: string, password: string): Promise<{ userId: string }> {
  const r = await c.query(
    `UPDATE setup_tokens t SET used_at = now() FROM users u
     WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > now() AND u.id = t.user_id AND u.disabled_at IS NULL
     RETURNING t.user_id`, [sha256(token)]);
  const userId = r.rows[0]?.user_id as string | undefined;
  if (!userId) throw new Gone("Este enlace ha caducado o ya se ha usado. Pide uno nuevo.");
  await c.query("UPDATE users SET password_hash = $2 WHERE id = $1", [userId, await hashPassword(password)]);
  await c.query("DELETE FROM auth_sessions WHERE user_id = $1", [userId]);
  return { userId };
}
