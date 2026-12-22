import { api } from "@/server/http";
import { requireGuardianOf, requireRecentAuth } from "@/server/access";
import { pool } from "@/server/db";
import { exportProfile } from "@/server/services/export";

export const GET = api(async (req, ctx) => {
  const a = await requireGuardianOf(req, ctx.params.id!);
  requireRecentAuth(a);
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "json";
  const out = await exportProfile(pool(), a, ctx.params.id!, format);
  return new Response(out.body, { headers: { "content-type": out.contentType, "content-disposition": `attachment; filename="${out.filename}"`, "cache-control": "no-store" } });
});
