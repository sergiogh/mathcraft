import { z } from "zod";
import { api } from "@/server/http";
import { requireGuardianOf } from "@/server/access";
import { pool } from "@/server/db";
import { withTx } from "@/server/tx";
import { getFocus, setFocus, MAX_FOCUS } from "@/server/services/focus";

export const GET = api(async (req, ctx) => { await requireGuardianOf(req, ctx.params.id!); return getFocus(pool(), ctx.params.id!); });
export const PUT = api(async (req, ctx) => {
  await requireGuardianOf(req, ctx.params.id!);
  const { skillIds } = await ctx.body(z.object({ skillIds: z.array(z.string().min(1).max(40)).max(MAX_FOCUS) }));
  return withTx((c) => setFocus(c, ctx.params.id!, skillIds));
});
