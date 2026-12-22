import { z } from "zod";
import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { withTx } from "@/server/tx";
import { lockSession, skip } from "@/server/services/sessions";

export const POST = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  const { itemId } = await ctx.body(z.object({ itemId: z.uuid() }));
  return withTx(async (c) => {
    const v = await skip(c, await lockSession(c, ctx.params.id!, actor.profileId), itemId);
    return { nextItem: v.item, sessionProgress: v.progress };
  });
});
