import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { pool } from "@/server/db";
import { withTx } from "@/server/tx";
import { readSession, view } from "@/server/services/sessions";
import { examGet } from "@/server/services/exams";

export const GET = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  const s = await readSession(pool(), ctx.params.id!, actor.profileId);
  if (s.mode === "exam") return withTx((c) => examGet(c, s.id, actor.profileId));
  return view(pool(), s.id, actor.profileId);
});
