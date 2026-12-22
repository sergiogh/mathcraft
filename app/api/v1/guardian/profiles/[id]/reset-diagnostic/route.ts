import { api } from "@/server/http";
import { requireGuardianOf, requireRecentAuth } from "@/server/access";
import { withTx } from "@/server/tx";
import { resetDiagnostic } from "@/server/services/guardian";

export const POST = api(async (req, ctx) => {
  const a = await requireGuardianOf(req, ctx.params.id!);
  requireRecentAuth(a);
  return withTx((c) => resetDiagnostic(c, a, ctx.params.id!));
});
