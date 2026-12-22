import { timingSafeEqual } from "node:crypto";
import { json } from "@/server/http";
import { pool } from "@/server/db";
import { runRetention } from "@/server/services/export";

const authorized = (req: Request) => {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  return Boolean(secret) && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
};

/** Vercel Cron (daily). Sends Authorization: Bearer $CRON_SECRET. */
export async function GET(req: Request): Promise<Response> {
  if (!authorized(req)) return json({ error: "unauthorized" }, 401);
  return json(await runRetention(pool()));
}
