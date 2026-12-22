import { api } from "@/server/http";
import { requireGuardian } from "@/server/access";
import { pool } from "@/server/db";
import { rateLimit, LIMITS } from "@/server/ratelimit";
import { archivePaper, getPaper, updatePaper } from "@/server/services/papers";
import { PaperBody } from "../route";

const id = (raw: string) => decodeURIComponent(raw);

export const GET = api(async (req, ctx) => getPaper(pool(), (await requireGuardian(req)).familyId, id(ctx.params.id!)));

export const PUT = api(async (req, ctx) => {
  const a = await requireGuardian(req);
  await rateLimit(`mut:${a.userId}`, ...LIMITS.mutations);
  return updatePaper(pool(), a, id(ctx.params.id!), await ctx.body(PaperBody));
});

export const DELETE = api(async (req, ctx) => archivePaper(pool(), await requireGuardian(req), id(ctx.params.id!)));
