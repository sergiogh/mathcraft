import "server-only";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import type { Queryable } from "../db";
import { Conflict, NotFound } from "../http";
import type { Actor } from "../auth";
import type { Difficulty, ExercisePublic, AnswerInput, SimpleInput } from "@/engine/types";
import { grade, type GradeResult } from "@/engine/grading";
import { scoreExam, SCORING_VERSION, type Criterion, type Slot } from "@/engine/exams";
import { XP, rankingXpAllowance } from "@/engine/xp";
import { localDate } from "@/engine/time";
import { Q } from "@/math/rational";
import { loadSettings } from "./model";
import { createExercise, createCustomExercise } from "./exercises";
import { normalizePaperId, resolvePaper } from "./papers";
import { items, lockSession, readSession, type SessionRow } from "./sessions";

export const EXAM_GRACE_MS = 5000;
export const MAIN_PART = "main";

type SlotJson = { slotId: string; criterion: Criterion; points: string; familyId: string; level: Difficulty; variant?: string; seed: string; questionId?: string };

/**
 * Start an exam from a built-in or family paper. An open exam of the same paper is resumed; an open exam of another
 * paper blocks (409). A guardian assignment of the paper fixes the timer, whatever the client asks.
 */
export async function createExam(c: PoolClient, actor: Actor & { profileId: string }, rawPaperId: string, timedAsked: boolean): Promise<SessionRow> {
  if (typeof rawPaperId !== "string" || !rawPaperId) throw new NotFound("Examen desconocido.");
  const paperId = normalizePaperId(rawPaperId);
  const open = await c.query<SessionRow>("SELECT *, local_date::text FROM sessions WHERE profile_id = $1 AND mode = 'exam' AND state IN ('new','in_progress') FOR UPDATE", [actor.profileId]);
  for (const s of open.rows) {
    if (isExpired(s)) await finishExam(c, s);
    else if (String(s.config_json.blueprintId) === paperId) return s;
    else throw new Conflict("Termina primero tu examen abierto. Te espera en Hoy.", "exam_open");
  }
  const settings = await loadSettings(c, actor.profileId);
  const paper = await resolvePaper(c, actor.familyId, paperId, settings.enabledUnits, randomBytes(8).toString("hex"));
  const assigned = (await c.query<{ timed: boolean | null }>(
    "SELECT (scope_json->>'timed')::boolean timed FROM assignments WHERE profile_id = $1 AND state = 'open' AND scope_json->>'paperId' = $2 ORDER BY created_at DESC LIMIT 1", [actor.profileId, paperId])).rows[0];
  const timed = assigned?.timed ?? timedAsked;
  const today = localDate(new Date().toISOString(), actor.tz);
  const r = await c.query<SessionRow>(
    `INSERT INTO sessions(profile_id, mode, state, local_date, timezone_snapshot, target_count, config_json, started_at, deadline_at)
     VALUES ($1, 'exam', 'in_progress', $2, $3, $4, $5, now(), CASE WHEN $6::int IS NULL THEN NULL ELSE now() + make_interval(mins => $6::int) END) RETURNING *, local_date::text`,
    [actor.profileId, today, actor.tz, paper.slots.length, { queue: [], blueprintId: paper.paperId, paperName: paper.name, minutes: paper.minutes, timed }, timed ? paper.minutes : null]);
  const s = r.rows[0]!;
  const avoid: string[] = [];
  for (const [i, sl] of paper.slots.entries()) {
    const { id, ex } = sl.question
      ? await createCustomExercise(c, actor.profileId, sl.question)
      : await createExercise(c, actor.profileId, sl.familyId, sl.level, { variant: sl.variant, avoid });
    avoid.push(ex.fingerprint);
    const slot: SlotJson = { slotId: sl.id, criterion: sl.criterion, points: sl.points.toString(), familyId: sl.familyId, level: sl.level, variant: sl.variant, seed: sl.seed, questionId: sl.question?.id };
    await c.query("INSERT INTO session_items(session_id, exercise_id, position, kind, max_points, slot_json) VALUES ($1,$2,$3,'exam_part',$4,$5)", [s.id, id, i, slot.points, slot]);
  }
  return s;
}

export const isExpired = (s: SessionRow, now = Date.now()) => Boolean(s.deadline_at && now > s.deadline_at.getTime() + EXAM_GRACE_MS);

export type ExamItemView = { itemId: string; position: number; criterion: Criterion; points: string; flagged: boolean; exercise: ExercisePublic; drafts: Record<string, { input: unknown; revision: number }> };

export async function examView(c: Queryable, s: SessionRow) {
  const all = await items(c, s.id);
  const flags = await c.query<{ id: string; flagged: boolean; slot_json: SlotJson }>("SELECT id, flagged, slot_json FROM session_items WHERE session_id = $1", [s.id]);
  const drafts = await c.query<{ session_item_id: string; part_id: string; input_json: unknown; revision: number; late: boolean }>(
    "SELECT ea.* FROM exam_answers ea JOIN session_items si ON si.id = ea.session_item_id WHERE si.session_id = $1", [s.id]);
  const meta = new Map(flags.rows.map((f) => [f.id, f]));
  return {
    sessionId: s.id, mode: "exam", state: s.state, blueprintId: s.config_json.blueprintId, paperName: (s.config_json.paperName as string | undefined) ?? null, minutes: s.config_json.minutes,
    deadlineAt: s.deadline_at?.toISOString() ?? null, serverNow: new Date().toISOString(),
    progress: { completed: new Set(drafts.rows.map((d) => d.session_item_id)).size, target: s.target_count },
    item: null,
    items: all.map((i): ExamItemView => ({
      itemId: i.id, position: i.position, criterion: meta.get(i.id)!.slot_json.criterion, points: meta.get(i.id)!.slot_json.points, flagged: meta.get(i.id)!.flagged,
      exercise: i.public_json,
      drafts: Object.fromEntries(drafts.rows.filter((d) => d.session_item_id === i.id).map((d) => [d.part_id, { input: d.input_json, revision: d.revision }])),
    })),
    result: s.state === "completed" ? s.config_json.summary : undefined,
  };
}

/** GET with lazy expiry: an exam past its deadline is graded on first read. */
export async function examGet(c: PoolClient, sessionId: string, profileId: string) {
  let s = await readSession(c, sessionId, profileId);
  if (s.state === "in_progress" && isExpired(s)) {
    s = await lockSession(c, sessionId, profileId);
    if (s.state === "in_progress") await finishExam(c, s);
    s = await readSession(c, sessionId, profileId);
  }
  return examView(c, s);
}

export type SaveBody = { itemId: string; partId: string; input: SimpleInput; revision: number };

/** Draft autosave with optimistic revision. After the deadline answers are kept as late and never graded. */
export async function saveAnswer(c: Queryable, s: SessionRow, b: SaveBody): Promise<{ revision: number; late: boolean; stored: boolean }> {
  if (s.mode !== "exam") throw new Conflict("No es un examen.", "not_exam");
  if (s.state !== "in_progress" && s.state !== "completed" && s.state !== "expired") throw new Conflict("Este examen está cerrado.", "session_closed");
  const it = await c.query<{ id: string; parts: { id: string }[] | null }>(
    "SELECT si.id, e.public_json->'parts' parts FROM session_items si JOIN exercises e ON e.id = si.exercise_id WHERE si.id = $1 AND si.session_id = $2 FOR UPDATE OF si", [b.itemId, s.id]);
  const row = it.rows[0];
  if (!row) throw new NotFound();
  const partIds = row.parts ? row.parts.map((p) => p.id) : [MAIN_PART];
  if (!partIds.includes(b.partId)) throw new NotFound("Parte desconocida.");
  const late = s.state !== "in_progress" || isExpired(s);
  const cur = (await c.query<{ revision: number; input_json: unknown; late: boolean }>("SELECT revision, input_json, late FROM exam_answers WHERE session_item_id = $1 AND part_id = $2", [b.itemId, b.partId])).rows[0];
  if (late) {
    if (cur) return { revision: cur.revision, late: true, stored: false };
    await c.query("INSERT INTO exam_answers(session_item_id, part_id, revision, input_json, late) VALUES ($1,$2,$3,$4,true)", [b.itemId, b.partId, b.revision, b.input]);
    return { revision: b.revision, late: true, stored: true };
  }
  if (cur && b.revision === cur.revision && JSON.stringify(cur.input_json) === JSON.stringify(b.input)) return { revision: cur.revision, late: false, stored: true };
  if (b.revision !== (cur?.revision ?? 0) + 1) throw new Conflict("Esta respuesta se cambió en otro dispositivo. Recarga para ver la última versión.", "stale_revision");
  await c.query(
    `INSERT INTO exam_answers(session_item_id, part_id, revision, input_json) VALUES ($1,$2,$3,$4)
     ON CONFLICT (session_item_id, part_id) DO UPDATE SET revision = $3, input_json = $4, saved_at = now()`, [b.itemId, b.partId, b.revision, b.input]);
  return { revision: b.revision, late: false, stored: true };
}

export async function setFlag(c: Queryable, s: SessionRow, itemId: string, flagged: boolean) {
  const r = await c.query("UPDATE session_items SET flagged = $3 WHERE id = $1 AND session_id = $2", [itemId, s.id, flagged]);
  if (!r.rowCount) throw new NotFound();
  return { flagged };
}

export type ExamSummary = {
  raw: string; max: string; grade10: number; attemptIndex: number; blueprintId: string;
  byCriterion: Record<Criterion, { points: string; max: string; pct: number | null; points80: number | null; level: number | null }>; xp: number; remediationSkills: string[]; status: "graded";
};

/** Grade the last on-time saved answer of every part; write the result once. */
export async function finishExam(c: Queryable, s: SessionRow): Promise<ExamSummary> {
  if (s.state === "completed" && s.config_json.summary) return s.config_json.summary as ExamSummary;
  if (s.state !== "in_progress") throw new Conflict("Este examen está cerrado.", "session_closed");
  const all = await items(c, s.id);
  const slotRows = (await c.query<{ id: string; slot_json: SlotJson }>("SELECT id, slot_json FROM session_items WHERE session_id = $1", [s.id])).rows;
  const slotOf = new Map(slotRows.map((r) => [r.id, r.slot_json]));
  const answers = (await c.query<{ session_item_id: string; part_id: string; input_json: SimpleInput }>(
    "SELECT ea.session_item_id, ea.part_id, ea.input_json FROM exam_answers ea JOIN session_items si ON si.id = ea.session_item_id WHERE si.session_id = $1 AND NOT ea.late", [s.id])).rows;
  const slots: Slot[] = [];
  const grades: Record<string, GradeResult> = {};
  const weak: string[] = [];
  for (const it of all) {
    const sj = slotOf.get(it.id)!;
    slots.push({ id: sj.slotId, criterion: sj.criterion, familyId: sj.familyId, level: sj.level, variant: sj.variant, points: parsePoints(sj.points), seed: sj.seed });
    const mine = answers.filter((a) => a.session_item_id === it.id);
    const ex = it.private_json;
    let input: AnswerInput | undefined;
    if (ex.answer.kind === "steps") input = { parts: Object.fromEntries(mine.map((a) => [a.part_id, a.input_json])) };
    else input = mine.find((a) => a.part_id === MAIN_PART)?.input_json;
    let g: GradeResult | undefined;
    if (input && (ex.answer.kind !== "steps" || mine.length)) {
      g = grade(ex.answer, input, ex.errorSignatures, { guidedCarryForward: true });
      if (g.invalid && ex.answer.kind !== "steps") g = { ...g, correct: false, score: 0 };
      grades[sj.slotId] = g;
    }
    if (!g || g.score < 0.5) weak.push(ex.skillIds[0]!);
    await c.query("UPDATE session_items SET state = $2 WHERE id = $1", [it.id, !input ? "skipped" : g?.correct ? "correct" : "wrong"]);
  }
  const sc = scoreExam(slots, grades);
  const blueprintId = String(s.config_json.blueprintId);
  const prev = Number((await c.query<{ n: string }>("SELECT count(*) n FROM exam_results WHERE profile_id = $1 AND blueprint_id = $2", [s.profile_id, blueprintId])).rows[0]!.n);
  const byCriterion = Object.fromEntries(Object.entries(sc.byCriterion).map(([k, v]) => [k, { points: v.points.toString(), max: v.max.toString(), pct: v.pct, points80: v.points80, level: v.level }])) as ExamSummary["byCriterion"];
  await c.query(
    "INSERT INTO exam_results(session_id, raw_points, max_points, rubric_json, status, version, blueprint_id, attempt_index, profile_id) VALUES ($1,$2,$3,$4,'graded',1,$5,$6,$7)",
    [s.id, sc.raw.toString(), sc.max.toString(), { scoringVersion: SCORING_VERSION, byCriterion, grade10: sc.grade10, paperName: s.config_json.paperName ?? null, bySlot: Object.fromEntries(Object.entries(sc.bySlot).map(([k, v]) => [k, { earned: v.earned.toString(), max: v.max.toString() }])) }, blueprintId, prev + 1, s.profile_id]);
  const today = localDate(new Date().toISOString(), s.timezone_snapshot);
  const rank = Number((await c.query<{ n: string }>("SELECT COALESCE(sum(ranking_points), 0) n FROM xp_events WHERE profile_id = $1 AND local_date = $2", [s.profile_id, today])).rows[0]!.n);
  const ins = await c.query("INSERT INTO xp_events(profile_id, event_type, source_id, points, ranking_points, local_date) VALUES ($1,'exam',$2,$3,$4,$5) ON CONFLICT DO NOTHING",
    [s.profile_id, s.id, XP.EXAM, rankingXpAllowance(rank, XP.EXAM), today]);
  // A finished practice exam counts for the streak on the day it is handed in (spec: mission "o un simulacro").
  await c.query("INSERT INTO daily_activity(profile_id, local_date, xp, streak_credit) VALUES ($1,$2,$3,true) ON CONFLICT (profile_id, local_date) DO UPDATE SET xp = daily_activity.xp + $3, streak_credit = true",
    [s.profile_id, today, ins.rowCount ? XP.EXAM : 0]);
  const remediationSkills = [...new Set(weak)].slice(0, 6);
  // Only an exam started under the assignment's rules completes it: begun after it was set, and timed if it asks for a timer.
  await c.query(
    `UPDATE assignments SET state = 'done' WHERE profile_id = $1 AND state = 'open' AND scope_json->>'paperId' = $2
       AND created_at <= $3 AND (NOT COALESCE((scope_json->>'timed')::boolean, false) OR $4)`,
    [s.profile_id, blueprintId, s.started_at ?? new Date(0), s.deadline_at !== null]);
  // One open exam-generated assignment per profile; system-created, so no guardian is named.
  await c.query("UPDATE assignments SET state = 'cancelled' WHERE profile_id = $1 AND source = 'exam' AND state = 'open'", [s.profile_id]);
  if (remediationSkills.length)
    await c.query("INSERT INTO assignments(guardian_id, profile_id, scope_json, source) VALUES (NULL, $1, $2, 'exam')", [s.profile_id, { skillIds: remediationSkills, sessionId: s.id, label: "Práctica después del examen" }]);
  const summary: ExamSummary = { raw: sc.raw.toString(), max: sc.max.toString(), grade10: sc.grade10, attemptIndex: prev + 1, blueprintId, byCriterion, xp: ins.rowCount ? XP.EXAM : 0, remediationSkills, status: "graded" };
  await c.query("UPDATE sessions SET state = 'completed', completed_at = now(), config_json = config_json || jsonb_build_object('summary', $2::jsonb) WHERE id = $1", [s.id, JSON.stringify(summary)]);
  return summary;
}

function parsePoints(s: string): Q {
  const [n, d] = s.split("/");
  return d ? Q.of(BigInt(n!), BigInt(d)) : Q.parseDecimal(n!);
}
