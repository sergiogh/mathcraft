import { api } from "@/server/http";
import { requireGuardian } from "@/server/access";
import { withTx } from "@/server/tx";
import { ensureSandbox } from "@/server/services/papers";

/** Create (once) the guardian's private practice profile. Idempotent. */
export const POST = api(async (req) => {
  const a = await requireGuardian(req);
  return withTx((c) => ensureSandbox(c, a));
});
