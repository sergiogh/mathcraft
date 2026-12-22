import { randomUUID } from "node:crypto";
import { query } from "@/server/db";
import { canonicalInput } from "@/engine/grading";
import type { ExercisePrivate } from "@/engine/types";
import { Q } from "@/math/rational";
import * as Sessions from "@app/api/v1/sessions/route";
import * as Session from "@app/api/v1/sessions/[id]/route";
import * as Attempts from "@app/api/v1/sessions/[id]/attempts/route";
import { call } from "./helpers";

export async function privateOf(itemId: string): Promise<ExercisePrivate> {
  const [r] = await query<{ private_json: ExercisePrivate }>("SELECT e.private_json FROM session_items si JOIN exercises e ON e.id = si.exercise_id WHERE si.id = $1", [itemId]);
  return r!.private_json;
}
export const rightAnswer = async (itemId: string) => canonicalInput((await privateOf(itemId)).answer);
export async function wrongAnswer(itemId: string) {
  const ex = await privateOf(itemId);
  const a = ex.answer;
  if (a.kind === "number") return { text: Q.fromJSON(a.value).add(Q.of(1)).toString().replace(".", ",") };
  if (a.kind === "choice") return { ids: (ex.choices ?? []).map((c) => c.id).filter((id) => !a.choiceIds.includes(id)).slice(0, 1) };
  if (a.kind === "order") return { ids: [...a.itemIds].reverse() };
  if (a.kind === "quotientRemainder") return { quotient: "0", remainder: "0" };
  return canonicalInput({ ...a, kind: a.kind } as never) as never;
}

export async function start(cookie: string, body: Record<string, unknown>) {
  const r = await call(Sessions.POST, "POST", "/api/v1/sessions", { cookie, body });
  if (r.status !== 200) throw new Error(`start ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}
export const get = (cookie: string, id: string) => call(Session.GET, "GET", `/api/v1/sessions/${id}`, { cookie, params: { id } });
export const attempt = (cookie: string, id: string, body: Record<string, unknown>) =>
  call(Attempts.POST, "POST", `/api/v1/sessions/${id}/attempts`, { cookie, params: { id }, body: { idempotencyKey: randomUUID(), activeMs: 4000, ...body } });
