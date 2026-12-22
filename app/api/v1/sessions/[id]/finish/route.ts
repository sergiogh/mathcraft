import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { withTx } from "@/server/tx";
import { lockSession } from "@/server/services/sessions";
import { finishSession } from "@/server/services/finish";
import { finishSprint } from "@/server/services/gamification";
import { finishExam } from "@/server/services/exams";

export const POST = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  return withTx(async (c) => {
    const s = await lockSession(c, ctx.params.id!, actor.profileId);
    return s.mode === "sprint" ? finishSprint(c, s) : s.mode === "exam" ? finishExam(c, s) : finishSession(c, s);
  });
});
