import { z } from "zod";
import { api, NotFound } from "@/server/http";
import { requireGuardian } from "@/server/access";
import { pool } from "@/server/db";
import { setAssignmentState } from "@/server/services/guardian";

export const PATCH = api(async (req, ctx) => {
  const a = await requireGuardian(req);
  if (!/^[0-9a-f-]{36}$/i.test(ctx.params.id!)) throw new NotFound();
  const { state } = await ctx.body(z.object({ state: z.enum(["open", "done", "cancelled"]) }));
  return setAssignmentState(pool(), a, ctx.params.id!, state);
});
