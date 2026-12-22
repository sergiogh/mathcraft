import { z } from "zod";
import { api } from "@/server/http";
import { requireGuardianOf } from "@/server/access";
import { pool } from "@/server/db";
import { withTx } from "@/server/tx";
import { getSettings, updateSettings } from "@/server/services/guardian";
import { UNITS } from "@/curriculum/units";
import { isValidTimeZone } from "@/engine/time";

const Body = z.object({
  sessionMinutes: z.union([z.literal(10), z.literal(15), z.literal(20), z.literal(25), z.literal(30)]).optional(),
  shortMinutes: z.number().int().min(5).max(15).optional(),
  timerPref: z.enum(["off", "calm", "visible"]).optional(),
  enabledUnits: z.array(z.enum(UNITS.map((u) => u.id) as [string, ...string[]])).max(20).optional(),
  timezone: z.string().max(64).refine(isValidTimeZone, "invalid time zone").optional(),
  rankingEnabled: z.boolean().optional(),
  retentionMonths: z.number().int().min(1).max(60).optional(),
}).strict();

export const GET = api(async (req, ctx) => getSettings(pool(), await requireGuardianOf(req, ctx.params.id!), ctx.params.id!));
export const PATCH = api(async (req, ctx) => {
  const a = await requireGuardianOf(req, ctx.params.id!);
  const b = await ctx.body(Body);
  return withTx((c) => updateSettings(c, a, ctx.params.id!, b as Parameters<typeof updateSettings>[3]));
});
