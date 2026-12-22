import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { pool } from "@/server/db";
import { challengesView } from "@/server/services/gamification";

export const GET = api(async (req) => {
  const actor = await requireStudent(req);
  return challengesView(pool(), actor.profileId, actor.tz);
});
