import { z } from "zod";
import { api } from "@/server/http";
import { requireActor } from "@/server/access";
import { pool } from "@/server/db";
import { leaderboard } from "@/server/services/gamification";

const Q = z.object({
  scope: z.enum(["self", "family"]).default("self"),
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  challengeId: z.string().max(40).optional(),
  duration: z.coerce.number().int().pipe(z.union([z.literal(60), z.literal(90), z.literal(120)])).optional(),
});

export const GET = api(async (req) => {
  const actor = await requireActor(req);
  const q = Q.parse(Object.fromEntries(new URL(req.url).searchParams));
  return leaderboard(pool(), actor, q);
});
