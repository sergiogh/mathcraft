import "server-only";
import { z } from "zod";
import { pool, query, type Queryable } from "./db";
import { newToken, sha256 } from "./tokens";
import { verifyPassword, dummyHash, PASSWORD_MIN, PASSWORD_MAX } from "./passwords";
import { rateLimit, LIMITS } from "./ratelimit";
import { queueCookie, Unauthorized } from "./http";

export const COOKIE = "mq_session";
export const SESSION_DAYS = 180;
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const passwordSchema = z.string().min(PASSWORD_MIN, `Usa al menos ${PASSWORD_MIN} caracteres.`).max(PASSWORD_MAX);

const secure = () => process.env.NODE_ENV === "production" || (process.env.APP_URL ?? "").startsWith("https://");
export const sessionCookie = (token: string) => `${COOKIE}=${token}; HttpOnly;${secure() ? " Secure;" : ""} SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`;
export const clearCookie = () => `${COOKIE}=; HttpOnly;${secure() ? " Secure;" : ""} SameSite=Lax; Path=/; Max-Age=0`;

export async function createSession(c: Queryable, userId: string, userAgent: string | null): Promise<string> {
  const { token, hash } = newToken();
  await c.query(`INSERT INTO auth_sessions(user_id, token_hash, expires_at, user_agent) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days', $3)`, [userId, hash, userAgent?.slice(0, 200) ?? null]);
  return token;
}

export const LOGIN_FAILED = "El correo o la contraseña no son correctos.";

export async function login(emailRaw: string, password: string, ip: string, userAgent: string | null = null): Promise<{ cookie: string; role: string }> {
  const email = emailSchema.safeParse(emailRaw);
  const key = email.success ? email.data : emailRaw.trim().toLowerCase().slice(0, 254);
  await rateLimit(`login:ip:${ip}`, ...LIMITS.loginIp);
  await rateLimit(`login:email:${sha256(key)}`, ...LIMITS.loginEmail);
  const [u] = email.success
    ? await query<{ id: string; password_hash: string | null; role: string }>("SELECT id, password_hash, role FROM users WHERE email = $1 AND disabled_at IS NULL", [email.data])
    : [];
  const ok = await verifyPassword(password.slice(0, PASSWORD_MAX), u?.password_hash ?? (await dummyHash()));
  if (!u || !u.password_hash || !ok) throw new Unauthorized(LOGIN_FAILED, "login_failed");
  return { cookie: sessionCookie(await createSession(pool(), u.id, userAgent)), role: u.role };
}

export function readCookie(req: Request, name = COOKIE): string | null {
  const raw = req.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=") || null;
  }
  return null;
}

export async function logout(req: Request): Promise<string> {
  const t = readCookie(req);
  if (t) await query("DELETE FROM auth_sessions WHERE token_hash = $1", [sha256(t)]);
  return clearCookie();
}

export type Actor = {
  userId: string; role: "guardian" | "student"; familyId: string; profileId: string | null; tz: string; recentAuthAt: string; sessionId: string; email: string;
  /** True for a guardian using their private practice profile. */
  sandbox: boolean;
  /** Super admin: creates groups and tutors. Set only by scripts/make-admin.ts. */
  isAdmin: boolean;
};

const cache = new WeakMap<Request, Promise<Actor | null>>();

/** Resolve the signed-in user from the session cookie (memoised per request). Slides expiry once a day. */
export function getActor(req: Request): Promise<Actor | null> {
  let p = cache.get(req);
  if (!p) { p = resolve(req); cache.set(req, p); }
  return p;
}

async function resolve(req: Request): Promise<Actor | null> {
  const t = readCookie(req);
  if (!t || t.length > 100) return null;
  const [r] = await query<{ sid: string; user_id: string; role: "guardian" | "student"; family_id: string; profile_id: string | null; tz: string; reauth_at: Date; stale: boolean; email: string; sandbox: boolean; is_admin: boolean }>(
    `SELECT s.id sid, u.id user_id, u.role, u.family_id, COALESCE(u.profile_id, u.sandbox_profile_id) profile_id, u.email, COALESCE(p.timezone, f.timezone) tz, s.reauth_at, COALESCE(p.sandbox, false) sandbox, u.is_admin,
            s.last_seen_at < now() - interval '1 day' stale
     FROM auth_sessions s JOIN users u ON u.id = s.user_id JOIN families f ON f.id = u.family_id LEFT JOIN profiles p ON p.id = COALESCE(u.profile_id, u.sandbox_profile_id)
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.disabled_at IS NULL`, [sha256(t)]);
  if (!r) return null;
  if (r.stale) {
    await query(`UPDATE auth_sessions SET last_seen_at = now(), expires_at = now() + interval '${SESSION_DAYS} days' WHERE id = $1`, [r.sid]);
    queueCookie(req, sessionCookie(t));
  }
  return { userId: r.user_id, role: r.role, familyId: r.family_id, profileId: r.profile_id, tz: r.tz, recentAuthAt: r.reauth_at.toISOString(), sessionId: r.sid, email: r.email, sandbox: r.sandbox, isAdmin: r.is_admin };
}

/** Re-enter password for destructive guardian actions. */
export async function reauth(actor: Actor, password: string, ip: string): Promise<void> {
  void ip;
  await rateLimit(`reauth:${actor.userId}`, ...LIMITS.loginEmail);
  const [u] = await query<{ password_hash: string | null }>("SELECT password_hash FROM users WHERE id = $1", [actor.userId]);
  if (!u?.password_hash || !(await verifyPassword(password.slice(0, PASSWORD_MAX), u.password_hash))) throw new Unauthorized("La contraseña no es correcta.", "reauth_failed");
  await query("UPDATE auth_sessions SET reauth_at = now() WHERE id = $1", [actor.sessionId]);
}
