import { z } from "zod";
import { api } from "@/server/http";
import { requireGuardian } from "@/server/access";
import { pool } from "@/server/db";
import { rateLimit, LIMITS } from "@/server/ratelimit";
import { createPaper, listPapers } from "@/server/services/papers";

export const PaperBody = z.object({
  name: z.string().trim().min(1).max(60),
  minutes: z.number().int().min(5).max(90),
  slots: z.array(z.unknown()).max(30),
});

export const GET = api(async (req) => listPapers(pool(), (await requireGuardian(req)).familyId));

export const POST = api(async (req, ctx) => {
  const a = await requireGuardian(req);
  await rateLimit(`mut:${a.userId}`, ...LIMITS.mutations);
  return createPaper(pool(), a, await ctx.body(PaperBody));
});
