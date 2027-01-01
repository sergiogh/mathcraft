import { z } from "zod";
import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { withTx } from "@/server/tx";
import { giveToque, racesView } from "@/server/services/races";

export const GET = api(async (req) => { const a = await requireStudent(req); return withTx((c) => racesView(c, a)); });

/** Give a groupmate a "toque": an invitation to a 24 h point race. */
export const POST = api(async (req, ctx) => {
  const a = await requireStudent(req);
  const b = await ctx.body(z.object({ opponentId: z.uuid() }).strict());
  return withTx((c) => giveToque(c, a, b.opponentId));
});
