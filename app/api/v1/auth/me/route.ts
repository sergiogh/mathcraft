import { api } from "@/server/http";
import { requireActor } from "@/server/access";
import { query } from "@/server/db";

export const GET = api(async (req) => {
  const a = await requireActor(req);
  const [p] = a.profileId ? await query<{ alias: string; avatar_id: string }>("SELECT alias, avatar_id FROM profiles WHERE id = $1", [a.profileId]) : [];
  return { userId: a.userId, role: a.role, sandbox: a.sandbox, email: a.email, timezone: a.tz, profile: p ? { alias: p.alias, avatarId: p.avatar_id } : null };
});
