import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { pool } from "@/server/db";
import { progress } from "@/server/services/progress";

export const GET = api(async (req) => {
  const a = await requireStudent(req);
  return progress(pool(), a.profileId, a.tz);
});
