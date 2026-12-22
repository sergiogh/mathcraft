import { api } from "@/server/http";
import { requireGuardian } from "@/server/access";
import { pool } from "@/server/db";
import { rateLimit, LIMITS } from "@/server/ratelimit";
import { CustomQuestionInput } from "@/engine/custom";
import { createQuestion, listQuestions } from "@/server/services/papers";

export const GET = api(async (req) => listQuestions(pool(), (await requireGuardian(req)).familyId));

export const POST = api(async (req, ctx) => {
  const a = await requireGuardian(req);
  await rateLimit(`mut:${a.userId}`, ...LIMITS.mutations);
  return createQuestion(pool(), a, await ctx.body(CustomQuestionInput));
});
