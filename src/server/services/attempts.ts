import "server-only";
import { z } from "zod";
import type { PoolClient } from "pg";
import { Conflict } from "../http";
import type { Difficulty, ErrorTag, AnswerInput } from "@/engine/types";
import { hintCost, hintLadder } from "@/engine/hints";
import { CONCEPTUAL_TAGS } from "@/engine/types";
import { grade, type GradeResult } from "@/engine/grading";
import { diagnose, feedbackFor, LESSONS, type Lesson } from "@/engine/diagnose";
import { updateSkillState, nextReview, initialSkillState, recentIndependent, type Evidence } from "@/engine/adaptive";
import { xpForAttempt, rankingXpAllowance } from "@/engine/xp";
import { localDate } from "@/engine/time";
import { loadEvidence, loadStates, masteryOf, saveState } from "./model";
import { isRecentRepeat } from "./exercises";
import { assertOpen, insertRemediation, itemForUpdate, topUp, trailingWrong, view, type SessionRow, type SessionView } from "./sessions";

export const GRADING_VERSION = 1;

const Simple = z.union([
  z.object({ text: z.string().max(64) }).strict(),
  z.object({ ids: z.array(z.string().max(40)).max(30) }).strict(),
  z.object({ quotient: z.string().max(32), remainder: z.string().max(32) }).strict(),
]);
export const AnswerSchema = z.union([Simple, z.object({ parts: z.record(z.string().max(24), Simple).refine((r) => Object.keys(r).length <= 12) }).strict()]);
export const AttemptBody = z.object({
  itemId: z.uuid(), idempotencyKey: z.uuid(), answer: AnswerSchema, activeMs: z.number().int().min(0).max(3_600_000), retry: z.boolean().optional(),
});
export type AttemptBody = z.infer<typeof AttemptBody>;

export type PracticeResult = {
  accepted: true; correct: boolean; formOk: boolean; message?: string; independent: boolean; earnedXp: number;
  feedback: { praise?: string; issue?: string; rule?: string; ojo?: string }; solutionSteps: string[]; lesson?: Lesson; offerEasier: boolean; retryAvailable: boolean;
  parts?: Record<string, { correct: boolean; points: number; max: number }>;
  sessionProgress: { completed: number; target: number }; nextItem: SessionView["item"];
};
export type AttemptResult = PracticeResult | { accepted: false; reason: "invalid" | "already_answered" | "expired"; message?: string; sessionProgress?: SessionView["progress"]; nextItem?: SessionView["item"] };

const RETRY_MODES = new Set(["mission", "practice", "retry", "review", "assignment"]);

/** One attempt, in one SERIALIZABLE transaction with the session row locked. */
export async function submitAttempt(c: PoolClient, s: SessionRow, b: AttemptBody, tz: string): Promise<AttemptResult> {
  const prior = await c.query<{ result_json: AttemptResult }>("SELECT result_json FROM attempts WHERE profile_id = $1 AND idempotency_key = $2", [s.profile_id, b.idempotencyKey]);
  if (prior.rows[0]) return prior.rows[0].result_json;
  assertOpen(s);
  const it = await itemForUpdate(c, s, b.itemId);
  const canRetry = RETRY_MODES.has(s.mode) && it.state === "wrong" && it.n_attempts === 1;
  if (it.state !== "pending" && !(b.retry && canRetry)) {
    const v = await view(c, s.id, s.profile_id);
    return { accepted: false, reason: "already_answered", sessionProgress: v.progress, nextItem: v.item };
  }
  const ex = it.private_json;
  const g: GradeResult = grade(ex.answer, b.answer as AnswerInput, ex.errorSignatures, { guidedCarryForward: true });
  if (g.invalid) return { accepted: false, reason: "invalid", message: feedbackFor(g, diagnose(g)).issue };

  const attemptNo = it.n_attempts + 1;
  const hints = Number((await c.query<{ n: string }>("SELECT count(*) n FROM hint_events WHERE session_item_id = $1", [it.id])).rows[0]!.n);
  const repeat = await isRecentRepeat(c, s.profile_id, it.exercise_id, ex.fingerprint);
  const cost = hintCost(hints, hintLadder(ex).length);
  const independent = attemptNo === 1 && cost.independent && !repeat;
  const d = diagnose(g);
  const fb = feedbackFor(g, d);
  const tags = d.tags as ErrorTag[];
  const nowISO = new Date().toISOString();
  const today = localDate(nowISO, tz);
  const skillId = ex.skillIds[0]!;
  const level = ex.difficulty as Difficulty;

  // adaptivity
  const evidence: Evidence = { skillId, level, correct: g.correct, independent, localDate: today, templateKey: ex.templateKey, tags, activeMs: b.activeMs, at: nowISO };
  const ev = [evidence, ...(await loadEvidence(c, s.profile_id, skillId))];
  const before = (await loadStates(c, s.profile_id, skillId)).get(skillId) ?? initialSkillState(skillId, level);
  let st = updateSkillState(before, ev, evidence, { iso: nowISO, localDate: today });
  const nr = nextReview(st, evidence, { iso: nowISO, localDate: today, tz });
  st = { ...st, intervalStage: nr.intervalStage, dueAt: nr.dueAt, lastAdvanceDate: nr.lastAdvanceDate };
  await saveState(c, s.profile_id, st, masteryOf(ev, st, nowISO).score, recentIndependent(ev, skillId, st.activeLevel, nowISO).length);

  // XP (unique per profile+type+item, so retries never double-award)
  const recovery = g.correct && independent && cost.paid === 0 && (it.kind === "remediation" || it.kind === "retry");
  const guidedAwarded = Boolean((await c.query("SELECT 1 FROM xp_events WHERE profile_id = $1 AND event_type = 'guided' AND source_id = $2", [s.profile_id, it.id])).rowCount);
  const awards = xpForAttempt({ correct: g.correct, independent, level, guided: !independent, recovery, instanceGuidedAwarded: guidedAwarded, paidHints: cost.paid });
  let earnedXp = 0;
  for (const a of awards) {
    const today_rank = Number((await c.query<{ n: string }>("SELECT COALESCE(sum(ranking_points), 0) n FROM xp_events WHERE profile_id = $1 AND local_date = $2", [s.profile_id, today])).rows[0]!.n);
    const ins = await c.query(
      "INSERT INTO xp_events(profile_id, event_type, source_id, points, ranking_points, local_date) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
      [s.profile_id, a.type, it.id, a.points, rankingXpAllowance(today_rank, a.points), today]);
    if (ins.rowCount) earnedXp += a.points;
  }
  await c.query(
    `INSERT INTO daily_activity(profile_id, local_date, gradable_count, xp, active_ms) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (profile_id, local_date) DO UPDATE SET gradable_count = daily_activity.gradable_count + $3, xp = daily_activity.xp + $4, active_ms = daily_activity.active_ms + $5`,
    [s.profile_id, today, attemptNo === 1 ? 1 : 0, earnedXp, b.activeMs]);

  // session
  await c.query("UPDATE session_items SET state = $2 WHERE id = $1", [it.id, g.correct ? "correct" : "wrong"]);
  await c.query("UPDATE sessions SET state = 'in_progress', started_at = COALESCE(started_at, now()), active_ms = active_ms + $2 WHERE id = $1", [s.id, b.activeMs]);
  const conceptual = tags.find((t) => CONCEPTUAL_TAGS.includes(t));
  if (!g.correct && attemptNo === 1 && conceptual && s.mode !== "diagnostic" && it.kind !== "remediation") await insertRemediation(c, s, it.position, ex);
  const retryAvailable = !g.correct && attemptNo === 1 && RETRY_MODES.has(s.mode);
  const offerEasier = s.mode !== "diagnostic" && (await trailingWrong(c, s.id)) >= 3;
  await topUp(c, s);
  const v = await view(c, s.id, s.profile_id);

  const lessonTag = fb.lessonTag ?? (conceptual && d.confident ? conceptual : undefined);
  const result: PracticeResult = {
    accepted: true, correct: g.correct, formOk: g.formOk, message: g.message, independent, earnedXp,
    feedback: { praise: fb.praise, issue: fb.issue, rule: fb.rule, ojo: fb.ojo },
    solutionSteps: g.correct || !retryAvailable || s.mode === "diagnostic" ? ex.workedSolution : [],
    lesson: !g.correct && lessonTag ? LESSONS[lessonTag] : undefined,
    offerEasier, retryAvailable,
    parts: g.parts ? Object.fromEntries(Object.entries(g.parts).map(([k, p]) => [k, { correct: p.correct, points: p.points, max: p.max }])) : undefined,
    sessionProgress: v.progress, nextItem: v.item,
  };
  if (s.mode === "diagnostic") { result.feedback = g.correct ? { praise: "Saved." } : { praise: "Saved." }; result.lesson = undefined; result.solutionSteps = []; }
  const ins = await c.query(
    `INSERT INTO attempts(profile_id, session_item_id, attempt_no, idempotency_key, input_json, is_correct, partial_points, hint_count, independent, error_tags, active_ms, grading_version, result_json)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT DO NOTHING RETURNING id`,
    [s.profile_id, it.id, attemptNo, b.idempotencyKey, b.answer, g.correct, String(g.score), hints, independent, tags, b.activeMs, GRADING_VERSION, result]);
  if (!ins.rowCount) throw new Conflict("Envío duplicado.", "duplicate");
  return result;
}
