import { z } from "zod";
import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { rateLimit, LIMITS } from "@/server/ratelimit";
import { withTx } from "@/server/tx";
import { createOrResume, view } from "@/server/services/sessions";
import { createSprint } from "@/server/services/gamification";
import { createExam, examView } from "@/server/services/exams";
import { UNITS } from "@/curriculum/units";

const UnitIds = UNITS.map((u) => u.id) as [string, ...string[]];
export const CreateBody = z.object({
  mode: z.enum(["mission", "practice", "diagnostic", "retry", "review", "sprint", "exam"]),
  timed: z.boolean().optional(),
  duration: z.union([z.literal(60), z.literal(90), z.literal(120)]).optional(),
  missionMode: z.enum(["short", "normal", "intensive"]).optional(),
  minutes: z.union([z.literal(10), z.literal(15), z.literal(20), z.literal(25), z.literal(30)]).optional(),
  assignmentId: z.uuid().optional(),
  scope: z.object({ skillIds: z.array(z.string().max(40)).max(20).optional(), unit: z.enum(UnitIds).optional(), challengeId: z.string().max(40).optional(), blueprintId: z.string().max(60).optional() }).strict().optional(),
}).strict();

export const POST = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  await rateLimit(`mut:${actor.profileId}`, ...LIMITS.mutations);
  const body = await ctx.body(CreateBody);
  return withTx(async (c) => {
    if (body.mode === "exam") return examView(c, await createExam(c, actor, body.scope?.blueprintId ?? "", body.timed ?? true));
    const s = body.mode === "sprint"
      ? await createSprint(c, actor, body.scope?.challengeId ?? "", body.duration ?? 60)
      : await createOrResume(c, actor, body as Parameters<typeof createOrResume>[2]);
    return view(c, s.id, actor.profileId);
  });
});
