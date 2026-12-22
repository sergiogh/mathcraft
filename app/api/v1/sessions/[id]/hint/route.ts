import { z } from "zod";
import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { withTx } from "@/server/tx";
import { hint, lockSession } from "@/server/services/sessions";

export const POST = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  const { itemId, hintIndex } = await ctx.body(z.object({ itemId: z.uuid(), hintIndex: z.number().int().min(0).max(40) }));
  return withTx(async (c) => hint(c, await lockSession(c, ctx.params.id!, actor.profileId), itemId, hintIndex));
});
