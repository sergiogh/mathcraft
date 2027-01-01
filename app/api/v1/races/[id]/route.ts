import { z } from "zod";
import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { withTx } from "@/server/tx";
import { answerToque } from "@/server/services/races";

/** Accept or decline a toque you received, or cancel one you gave. */
export const POST = api(async (req, ctx) => {
  const a = await requireStudent(req);
  const b = await ctx.body(z.object({ action: z.enum(["accept", "decline", "cancel"]) }).strict());
  return withTx((c) => answerToque(c, a, ctx.params.id!, b.action));
});
