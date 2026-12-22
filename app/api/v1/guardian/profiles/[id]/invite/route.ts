import { api } from "@/server/http";
import { requireGuardianOf, requireRecentAuth } from "@/server/access";
import { withTx } from "@/server/tx";
import { regenerateLink } from "@/server/services/guardian";

/** New one-time setup (or reset) link for the student; earlier links stop working. A reset link can take over the account, so it needs a fresh password check. */
export const POST = api(async (req, ctx) => {
  const a = await requireGuardianOf(req, ctx.params.id!);
  requireRecentAuth(a);
  return withTx((c) => regenerateLink(c, a, ctx.params.id!));
});
