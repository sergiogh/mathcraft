import { z } from "zod";
import { api } from "@/server/http";
import { requireGuardian } from "@/server/access";
import { pool } from "@/server/db";
import { withTx } from "@/server/tx";
import { createStudent, listProfiles } from "@/server/services/guardian";

export const GET = api(async (req) => listProfiles(pool(), await requireGuardian(req)));

export const POST = api(async (req, ctx) => {
  const a = await requireGuardian(req);
  const b = await ctx.body(z.object({ email: z.string().max(254), alias: z.string().trim().min(1).max(24) }));
  return withTx((c) => createStudent(c, a, b.email, b.alias));
});
