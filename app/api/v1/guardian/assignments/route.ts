import { z } from "zod";
import { api } from "@/server/http";
import { requireGuardian, requireGuardianOf } from "@/server/access";
import { pool } from "@/server/db";
import { createAssignment, createPaperAssignment, listAssignments } from "@/server/services/guardian";

export const GET = api(async (req) => {
  const a = await requireGuardian(req);
  const pid = new URL(req.url).searchParams.get("profileId");
  if (pid) await requireGuardianOf(req, pid);
  return listAssignments(pool(), a, pid ?? undefined);
});

const Common = { profileId: z.uuid(), dueDate: z.iso.date().nullable().optional(), label: z.string().max(80).nullable().optional() };
const Body = z.union([
  z.object({ ...Common, skillIds: z.array(z.string().max(40)).min(1).max(20) }).strict(),
  z.object({ ...Common, paperId: z.string().max(60), timed: z.boolean() }).strict(),
]);

export const POST = api(async (req, ctx) => {
  const b = await ctx.body(Body);
  const a = await requireGuardianOf(req, b.profileId);
  if ("paperId" in b) return createPaperAssignment(pool(), a, b.profileId, b.paperId, b.timed, b.dueDate ?? null, b.label ?? null);
  return createAssignment(pool(), a, b.profileId, b.skillIds, b.dueDate ?? null, b.label ?? null);
});
