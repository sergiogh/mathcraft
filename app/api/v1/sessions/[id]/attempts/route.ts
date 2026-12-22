import { api, Conflict } from "@/server/http";
import { requireStudent } from "@/server/access";
import { rateLimit, LIMITS } from "@/server/ratelimit";
import { withTx } from "@/server/tx";
import { lockSession } from "@/server/services/sessions";
import { AttemptBody, submitAttempt } from "@/server/services/attempts";
import { sprintAttempt } from "@/server/services/gamification";

export const POST = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  await rateLimit(`attempt:${actor.profileId}`, ...LIMITS.attempts);
  const body = await ctx.body(AttemptBody);
  return withTx(async (c) => {
    const s = await lockSession(c, ctx.params.id!, actor.profileId);
    if (s.mode === "exam") throw new Conflict("Las respuestas del examen se guardan con PUT /answers.", "use_answers");
    return s.mode === "sprint" ? sprintAttempt(c, s, body) : submitAttempt(c, s, body, actor.tz);
  });
});
