import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { withTx } from "@/server/tx";
import { lockSession, setPaused } from "@/server/services/sessions";

export const POST = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  return withTx(async (c) => setPaused(c, await lockSession(c, ctx.params.id!, actor.profileId), false));
});
