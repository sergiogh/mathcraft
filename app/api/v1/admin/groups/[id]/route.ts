import { z } from "zod";
import { api } from "@/server/http";
import { requireAdmin } from "@/server/access";
import { withTx } from "@/server/tx";
import { groupName, renameGroup } from "@/server/services/admin";

export const PATCH = api(async (req, ctx) => {
  const a = await requireAdmin(req);
  const b = await ctx.body(z.object({ name: groupName }).strict());
  return withTx((c) => renameGroup(c, a, ctx.params.id!, b.name));
});
