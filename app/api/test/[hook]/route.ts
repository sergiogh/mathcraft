import { json } from "@/server/http";
import { query } from "@/server/db";
import { canonicalInput } from "@/engine/grading";
import type { ExercisePrivate } from "@/engine/types";

/** E2E-only hooks. Disabled unless E2E_TEST_HOOKS=1 outside Vercel and outside production builds. */
const enabled = () => process.env.E2E_TEST_HOOKS === "1" && !process.env.VERCEL && process.env.NODE_ENV !== "production";

export async function GET(req: Request, ctx: { params: Promise<{ hook: string }> }): Promise<Response> {
  if (!enabled()) return json({ error: "not_found" }, 404);
  const { hook } = await ctx.params;
  const url = new URL(req.url);
  if (hook === "item") {
    const [r] = await query<{ private_json: ExercisePrivate }>("SELECT e.private_json FROM session_items si JOIN exercises e ON e.id = si.exercise_id WHERE si.id = $1", [url.searchParams.get("itemId")]);
    if (!r) return json({ error: "not_found" }, 404);
    return json({ answer: canonicalInput(r.private_json.answer), signatures: r.private_json.errorSignatures, fingerprint: r.private_json.fingerprint });
  }
  if (hook === "attempts") {
    const [r] = await query<{ n: string }>("SELECT count(*) n FROM attempts a JOIN session_items si ON si.id = a.session_item_id WHERE si.session_id = $1", [url.searchParams.get("sessionId")]);
    return json({ count: Number(r!.n) });
  }
  if (hook === "reset-limits") {
    // The e2e suite signs the same seeded users in many times; reset the per-email login limiter between tests.
    await query("DELETE FROM rate_limits");
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}
