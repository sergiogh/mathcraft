import { api } from "@/server/http";
import { requireGuardianOf } from "@/server/access";
import { withTx } from "@/server/tx";
import { signOutStudent } from "@/server/services/guardian";

export const POST = api(async (req, ctx) => {
  const a = await requireGuardianOf(req, ctx.params.id!);
  return withTx((c) => signOutStudent(c, a, ctx.params.id!));
});
