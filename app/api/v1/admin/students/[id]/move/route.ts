import { z } from "zod";
import { api } from "@/server/http";
import { requireAdmin, requireRecentAuth } from "@/server/access";
import { withTx } from "@/server/tx";
import { moveStudent } from "@/server/services/admin";

export const POST = api(async (req, ctx) => {
  const a = await requireAdmin(req);
  const b = await ctx.body(z.object({ groupId: z.uuid() }).strict());
  requireRecentAuth(a);
  return withTx((c) => moveStudent(c, a, ctx.params.id!, b.groupId));
});
