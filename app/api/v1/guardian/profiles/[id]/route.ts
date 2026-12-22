import { z } from "zod";
import { api } from "@/server/http";
import { requireGuardianOf, requireRecentAuth } from "@/server/access";
import { withTx } from "@/server/tx";
import { deleteProfile } from "@/server/services/guardian";

export const DELETE = api(async (req, ctx) => {
  const a = await requireGuardianOf(req, ctx.params.id!);
  requireRecentAuth(a);
  const b = await ctx.body(z.object({ confirmAlias: z.string().max(24) }));
  return withTx((c) => deleteProfile(c, a, ctx.params.id!, b.confirmAlias));
});
