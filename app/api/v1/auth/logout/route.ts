import { api, queueCookie } from "@/server/http";
import { clearCookie, logout } from "@/server/auth";

/** Revoke the server session first; only then expire the cookie. If revocation fails (500) the cookie stays so the client can retry. */
export const POST = api(async (req) => {
  await logout(req);
  queueCookie(req, clearCookie());
  return { ok: true };
});
