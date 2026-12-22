import { z } from "zod";
import { api, clientIp, Gone } from "@/server/http";
import { createSession, passwordSchema, sessionCookie } from "@/server/auth";
import { consumeSetupToken, peekSetupToken } from "@/server/tokens";
import { rateLimit, LIMITS } from "@/server/ratelimit";
import { withTx } from "@/server/tx";
import { pool } from "@/server/db";
import { AVATAR_IDS } from "@/curriculum/avatars";

const Token = z.string().min(20).max(100);

/** Check a link before showing the form (POST so the token never sits in a URL or log). */
export const PUT = api(async (req, ctx) => {
  await rateLimit(`setup:ip:${clientIp(req)}`, ...LIMITS.setup);
  const { token } = await ctx.body(z.object({ token: Token }));
  const t = await peekSetupToken(pool(), token);
  if (!t) throw new Gone("Este enlace ha caducado o ya se ha usado. Pide uno nuevo.");
  return { email: t.email, role: t.role, purpose: t.purpose };
});

export const POST = api(async (req, ctx) => {
  await rateLimit(`setup:ip:${clientIp(req)}`, ...LIMITS.setup);
  const { token, password, avatarId } = await ctx.body(z.object({ token: Token, password: passwordSchema, avatarId: z.enum(AVATAR_IDS).optional() }));
  const { role, cookie } = await withTx(async (c) => {
    const { userId } = await consumeSetupToken(c, token, password);
    const u = await c.query<{ role: string; profile_id: string | null }>("SELECT role, profile_id FROM users WHERE id = $1", [userId]);
    const row = u.rows[0]!;
    if (avatarId && row.profile_id) await c.query("UPDATE profiles SET avatar_id = $2 WHERE id = $1", [row.profile_id, avatarId]);
    return { role: row.role, cookie: sessionCookie(await createSession(c, userId, req.headers.get("user-agent"))) };
  });
  ctx.headers.append("set-cookie", cookie);
  return { ok: true, role };
});
