import { api } from "@/server/http";
import { requireGuardianOf } from "@/server/access";
import { pool } from "@/server/db";
import { report } from "@/server/services/guardian";

export const GET = api(async (req, ctx) => report(pool(), await requireGuardianOf(req, ctx.params.id!), ctx.params.id!));
