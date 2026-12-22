import { api } from "@/server/http";
import { requireGuardian } from "@/server/access";
import { pool } from "@/server/db";
import { rateLimit, LIMITS } from "@/server/ratelimit";
import { CustomQuestionInput } from "@/engine/custom";
import { archiveQuestion, getQuestion, updateQuestion } from "@/server/services/papers";

export const GET = api(async (req, ctx) => getQuestion(pool(), (await requireGuardian(req)).familyId, ctx.params.id!));

export const PUT = api(async (req, ctx) => {
  const a = await requireGuardian(req);
  await rateLimit(`mut:${a.userId}`, ...LIMITS.mutations);
  return updateQuestion(pool(), a, ctx.params.id!, await ctx.body(CustomQuestionInput));
});

/** Archive: hidden from new papers, still reviewable in finished exams. */
export const DELETE = api(async (req, ctx) => archiveQuestion(pool(), await requireGuardian(req), ctx.params.id!));
