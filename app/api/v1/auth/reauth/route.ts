import { z } from "zod";
import { api, clientIp } from "@/server/http";
import { reauth } from "@/server/auth";
import { requireGuardian } from "@/server/access";

export const POST = api(async (req, ctx) => {
  const actor = await requireGuardian(req);
  const { password } = await ctx.body(z.object({ password: z.string().max(500) }));
  await reauth(actor, password, clientIp(req));
  return { ok: true };
});
