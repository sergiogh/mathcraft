import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { pool } from "@/server/db";
import { review } from "@/server/services/sessions";

export const GET = api(async (req, ctx) => {
  const actor = await requireStudent(req);
  return review(pool(), ctx.params.id!, actor.profileId);
});
