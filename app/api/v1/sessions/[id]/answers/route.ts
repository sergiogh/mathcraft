import { z } from "zod";
import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { rateLimit, LIMITS } from "@/server/ratelimit";
import { withTx } from "@/server/tx";
import { lockSession } from "@/server/services/sessions";
import { saveAnswer, setFlag } from "@/server/services/exams";
import { AnswerSchema } from "@/server/services/attempts";

const Simple = AnswerSchema.options[0];

export const PUT = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  await rateLimit(`attempt:${actor.profileId}`, ...LIMITS.attempts);
  const b = await ctx.body(z.object({ itemId: z.uuid(), partId: z.string().min(1).max(24), input: Simple, revision: z.number().int().min(1).max(100_000) }));
  return withTx(async (c) => saveAnswer(c, await lockSession(c, ctx.params.id!, actor.profileId), b));
});

export const PATCH = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  const b = await ctx.body(z.object({ itemId: z.uuid(), flagged: z.boolean() }));
  return withTx(async (c) => setFlag(c, await lockSession(c, ctx.params.id!, actor.profileId), b.itemId, b.flagged));
});
