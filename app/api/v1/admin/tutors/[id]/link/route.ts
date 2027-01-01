import { api } from "@/server/http";
import { requireAdmin, requireRecentAuth } from "@/server/access";
import { withTx } from "@/server/tx";
import { tutorLink } from "@/server/services/admin";

/** Fresh one-time link for a tutor (setup, or a password reset once they have signed in). */
export const POST = api(async (req, ctx) => {
  const a = await requireAdmin(req);
  requireRecentAuth(a);
  return withTx((c) => tutorLink(c, a, ctx.params.id!));
});
