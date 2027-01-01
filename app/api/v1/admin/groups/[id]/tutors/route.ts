import { z } from "zod";
import { api } from "@/server/http";
import { requireAdmin, requireRecentAuth } from "@/server/access";
import { withTx } from "@/server/tx";
import { addTutor } from "@/server/services/admin";

/** Another tutor for an existing group. */
export const POST = api(async (req, ctx) => {
  const a = await requireAdmin(req);
  const b = await ctx.body(z.object({ email: z.string().max(254) }).strict());
  requireRecentAuth(a);
  return withTx((c) => addTutor(c, a, ctx.params.id!, b.email));
});
