import { z } from "zod";
import { api, clientIp } from "@/server/http";
import { login } from "@/server/auth";

const Body = z.object({ email: z.string().max(300), password: z.string().max(500) });

export const POST = api(async (req, ctx) => {
  const { email, password } = await ctx.body(Body);
  const { cookie, role } = await login(email, password, clientIp(req), req.headers.get("user-agent"));
  ctx.headers.append("set-cookie", cookie);
  return { ok: true, role };
});
