import { z } from "zod";
import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { query } from "@/server/db";

const Body = z.object({
  sharingOptIn: z.boolean().optional(),
  timerPref: z.enum(["off", "calm", "visible"]).optional(),
  sessionMinutes: z.union([z.literal(10), z.literal(15), z.literal(20), z.literal(25), z.literal(30)]).optional(),
}).strict();

const read = async (profileId: string, sandbox = false) => {
  const [r] = await query<{ sharing_opt_in: boolean; timer_pref: string; session_minutes: number }>("SELECT sharing_opt_in, timer_pref, session_minutes FROM profile_settings WHERE profile_id = $1", [profileId]);
  return { sandbox, sharingOptIn: !sandbox && (r?.sharing_opt_in ?? false), timerPref: r?.timer_pref ?? "calm", sessionMinutes: r?.session_minutes ?? 20 };
};

export const GET = api(async (req) => { const a = await requireStudent(req); return read(a.profileId, a.sandbox); });

/** Student-controlled preferences. Curriculum and unit settings belong to the guardian. */
export const PATCH = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  const b = await ctx.body(Body);
  await query(
    `INSERT INTO profile_settings(profile_id, sharing_opt_in, timer_pref, session_minutes) VALUES ($1, COALESCE($2, false), COALESCE($3, 'calm'), COALESCE($4, 20))
     ON CONFLICT (profile_id) DO UPDATE SET sharing_opt_in = COALESCE($2, profile_settings.sharing_opt_in), timer_pref = COALESCE($3, profile_settings.timer_pref),
       session_minutes = COALESCE($4, profile_settings.session_minutes), updated_at = now()`,
    [actor.profileId, actor.sandbox ? false : b.sharingOptIn ?? null, b.timerPref ?? null, b.sessionMinutes ?? null]);
  return read(actor.profileId, actor.sandbox);
});
