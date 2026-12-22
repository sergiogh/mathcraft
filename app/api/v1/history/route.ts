import { api } from "@/server/http";
import { requireStudent } from "@/server/access";
import { pool } from "@/server/db";
import { history } from "@/server/services/progress";

export const GET = api(async (req) => history(pool(), (await requireStudent(req)).profileId));
