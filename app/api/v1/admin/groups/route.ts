import { z } from "zod";
import { api } from "@/server/http";
import { requireAdmin, requireRecentAuth } from "@/server/access";
import { pool } from "@/server/db";
import { withTx } from "@/server/tx";
import { createGroup, groupName, listGroups } from "@/server/services/admin";

export const GET = api(async (req) => { await requireAdmin(req); return listGroups(pool()); });

/** New group with its first tutor. Returns the tutor's one-time setup link. */
export const POST = api(async (req, ctx) => {
  const a = await requireAdmin(req);
  const b = await ctx.body(z.object({ name: groupName, tutorEmail: z.string().max(254) }).strict());
  requireRecentAuth(a);
  return withTx((c) => createGroup(c, a, b.name, b.tutorEmail));
});
