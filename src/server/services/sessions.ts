import "server-only";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import type { Queryable } from "../db";
import { Conflict, NotFound } from "../http";
import type { Actor } from "../auth";
import type { Difficulty, ExercisePublic, ExercisePrivate } from "@/engine/types";
import { families, familiesForSkill, getFamily } from "@/engine/registry";
import { selectBlock, type Candidate } from "@/engine/selector";
import { missionPlan, type MissionMode, type SectionKind } from "@/engine/mission";
import { DIAGNOSTIC_BLUEPRINT, DIAGNOSTIC_BLOCK } from "@/engine/diagnostic";
import { localDate } from "@/engine/time";
import { canonicalInput } from "@/engine/grading";
import { hintLadder, nextRungCost, type Rung } from "@/engine/hints";
import { SKILL_BY_ID, type UnitId } from "@/curriculum/skills";
import { buildCandidates, enabledSkillIds, loadEvidence, loadSettings, loadStates } from "./model";
import { focusSkillIds } from "./focus";
import { ARI_SKILLS, ARI_TARGET_SECONDS } from "@/curriculum/arithmetic";
import { isFast } from "@/engine/speed";
import { createExercise } from "./exercises";

export type PracticeMode = "mission" | "practice" | "diagnostic" | "retry" | "review" | "assignment";
export type ItemKind = SectionKind | "practice" | "diagnostic" | "retry" | "remediation";
export type QueueEntry = { kind: ItemKind; skillId: string; familyId: string; level?: Difficulty; levelDelta?: number; variant?: string };
export type SessionConfig = { missionMode?: MissionMode; minutes?: number; queue: QueueEntry[]; summary?: unknown; scope?: unknown; assignmentId?: string; diagnosticBlock?: number; [k: string]: unknown };

export type SessionRow = {
  id: string; profile_id: string; mode: string; state: string; local_date: string; timezone_snapshot: string; target_count: number;
  config_json: SessionConfig; deadline_at: Date | null; started_at: Date | null; completed_at: Date | null; active_ms: string; challenge_id: string | null; challenge_version: number | null;
};

export type ItemView = { itemId: string; position: number; section: ItemKind; state: string; attemptsUsed: number; hintsOpened: number; exercise: ExercisePublic };
export type SessionView = { sessionId: string; mode: string; state: string; progress: { completed: number; target: number }; item: ItemView | null; deadlineAt?: string };

export const OPEN_STATES = ["new", "in_progress", "paused"];
const AHEAD = 2;

export const familiesFor = (skillId: string) => {
  const own = familiesForSkill(skillId);
  return own.length ? own : families().filter((f) => f.skillIds.includes(skillId));
};

export async function lockSession(c: Queryable, sessionId: string, profileId: string): Promise<SessionRow> {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new NotFound();
  const r = await c.query<SessionRow>("SELECT *, local_date::text FROM sessions WHERE id = $1 AND profile_id = $2 FOR UPDATE", [sessionId, profileId]);
  if (!r.rows[0]) throw new NotFound();
  return r.rows[0];
}

export async function readSession(c: Queryable, sessionId: string, profileId: string): Promise<SessionRow> {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new NotFound();
  const r = await c.query<SessionRow>("SELECT *, local_date::text FROM sessions WHERE id = $1 AND profile_id = $2", [sessionId, profileId]);
  if (!r.rows[0]) throw new NotFound();
  return r.rows[0];
}

function fill(picked: Candidate[], pool: Candidate[], n: number): Candidate[] {
  const out = [...picked];
  const sorted = [...pool];
  for (let i = 0; out.length < n && sorted.length; i++) out.push(sorted[i % sorted.length]!);
  return out.slice(0, n);
}

const APPLIED: UnitId[] = ["APP", "PAT", "COM"];

/** Freeze the order of skills/families for a whole session; exercises are generated a few at a time. */
async function planQueue(c: Queryable, profileId: string, mode: PracticeMode, opts: { missionMode: MissionMode; minutes: number; skillIds?: string[]; unit?: UnitId; seed: string; diagnosticBlock?: number; assigned?: boolean }): Promise<QueueEntry[]> {
  if (mode === "diagnostic") {
    const block = DIAGNOSTIC_BLUEPRINT.slice((opts.diagnosticBlock ?? 0) * DIAGNOSTIC_BLOCK, ((opts.diagnosticBlock ?? 0) + 1) * DIAGNOSTIC_BLOCK);
    return block.flatMap((b) => {
      const fams = familiesFor(b.skillId);
      return fams.length ? [{ kind: "diagnostic" as const, skillId: b.skillId, familyId: fams[0]!.id, level: b.level }] : [];
    });
  }
  const settings = await loadSettings(c, profileId);
  const states = await loadStates(c, profileId);
  const ev = await loadEvidence(c, profileId);
  const now = new Date().toISOString();
  const enabled = enabledSkillIds(settings);
  const recent: string[] = [];
  const block = (pool: Candidate[], n: number, kind: ItemKind, levelDelta = 0): QueueEntry[] => {
    if (!pool.length || n <= 0) return [];
    const got = fill(selectBlock(pool, n, { seed: `${opts.seed}|${kind}`, recentFamilies: recent.slice(-4) }), pool, n);
    recent.push(...got.map((g) => g.familyId));
    return got.map((g) => ({ kind, skillId: g.skillId, familyId: g.familyId, levelDelta: levelDelta || undefined }));
  };

  if (mode === "practice" || mode === "assignment") {
    // What the guardian assigned is practised as assigned, even in units the student's settings leave out.
    const chosen = opts.assigned ? (opts.skillIds ?? []).filter((s) => SKILL_BY_ID.has(s))
      : opts.skillIds?.length ? opts.skillIds.filter((s) => enabled.includes(s)) : enabled.filter((s) => SKILL_BY_ID.get(s)!.unit === opts.unit);
    if (!chosen.length) throw new Conflict("No hay nada que practicar en esta selección.", "empty_scope");
    return block(buildCandidates(chosen, states, ev, now, opts.seed, chosen), 10, "practice");
  }
  const focus = await focusSkillIds(c, profileId);
  const cands = buildCandidates(enabled, states, ev, now, opts.seed, [], focus);
  if (!cands.length) throw new Conflict("No hay habilidades activadas.", "empty_scope");
  if (mode === "retry") {
    const wrong = [...new Set(ev.filter((e) => !e.correct && Date.parse(now) - Date.parse(e.at) < 14 * 86_400_000).map((e) => e.skillId))];
    if (!wrong.length) throw new Conflict("No hay errores recientes que repasar. ¡Bien!", "nothing_to_retry");
    return block(buildCandidates(wrong, states, ev, now, opts.seed, wrong), Math.min(8, Math.max(4, wrong.length * 2)), "retry");
  }
  if (mode === "review") {
    const due = cands.filter((x) => x.category === "due");
    return block(due.length ? due : cands.filter((x) => x.category === "strength").concat(due.length ? [] : cands), 8, "review");
  }
  const plan = missionPlan(opts.missionMode, opts.minutes, false).filter((s) => s.kind !== "sprint");
  const out: QueueEntry[] = [];
  for (const sec of plan) {
    let pool = cands;
    if (sec.kind === "quick") {
      // cálculo rápido: arithmetic skills that are not yet fast, else any arithmetic skill
      const ari = cands.filter((x) => ARI_SKILLS.includes(x.skillId));
      const slow = ari.filter((x) => !isFast(ev, x.skillId, ARI_TARGET_SECONDS[x.skillId]!));
      pool = slow.length ? slow : ari;
      if (!pool.length) continue;
    }
    if (sec.kind === "warmup") pool = cands.filter((x) => x.category !== "weak");
    if (sec.kind === "application") pool = cands.filter((x) => APPLIED.includes(SKILL_BY_ID.get(x.skillId)!.unit));
    if (sec.kind === "review") pool = cands.filter((x) => x.category === "due" || x.category === "strength");
    if (sec.kind === "warmup" || sec.kind === "review") pool = pool.map(({ focus: _f, ...x }) => x);
    out.push(...block(pool.length ? pool : cands, sec.count, sec.kind, sec.kind === "warmup" ? -1 : sec.kind === "exam_part" ? 1 : 0));
  }
  return out;
}

/** The skills of an open skills assignment of this student. */
async function assignedSkills(c: Queryable, profileId: string, assignmentId: string): Promise<string[]> {
  const a = (await c.query<{ state: string; scope_json: { skillIds?: string[] } }>("SELECT state, scope_json FROM assignments WHERE id = $1 AND profile_id = $2", [assignmentId, profileId])).rows[0];
  if (!a || !a.scope_json.skillIds?.length) throw new NotFound("Tarea desconocida.");
  if (a.state !== "open") throw new Conflict("Esta tarea ya está cerrada.", "assignment_closed");
  return a.scope_json.skillIds;
}

export type CreateInput = { mode: PracticeMode; missionMode?: MissionMode; minutes?: number; scope?: { skillIds?: string[]; unit?: UnitId }; assignmentId?: string };

/** Create a session, or resume the open one of the same mode for today. */
export async function createOrResume(c: PoolClient, actor: Actor & { profileId: string }, input: CreateInput): Promise<SessionRow> {
  if (input.assignmentId) input = { ...input, mode: "practice", scope: { skillIds: await assignedSkills(c, actor.profileId, input.assignmentId) } };
  const today = localDate(new Date().toISOString(), actor.tz);
  const open = await c.query<SessionRow>(
    `SELECT *, local_date::text FROM sessions WHERE profile_id = $1 AND mode = $2 AND state = ANY($3) AND local_date = $4 ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
    [actor.profileId, input.mode, OPEN_STATES, today]);
  const existing = open.rows[0];
  if (existing && (input.mode !== "practice" || (JSON.stringify(existing.config_json.scope ?? null) === JSON.stringify(input.scope ?? null) && existing.config_json.assignmentId === input.assignmentId))) return existing;
  if (existing) await c.query("UPDATE sessions SET state = 'abandoned' WHERE id = $1", [existing.id]);

  const settings = await loadSettings(c, actor.profileId);
  const minutes = input.minutes ?? settings.sessionMinutes;
  const missionMode = input.missionMode ?? "normal";
  let diagnosticBlock: number | undefined;
  if (input.mode === "diagnostic") {
    const r = await c.query<{ n: string }>(
      `SELECT count(*) n FROM sessions WHERE profile_id = $1 AND mode = 'diagnostic' AND state = 'completed'
       AND created_at > COALESCE((SELECT max(created_at) FROM diagnostic_baselines WHERE profile_id = $1), 'epoch')`, [actor.profileId]);
    diagnosticBlock = Number(r.rows[0]!.n) % 2;
  }
  const seed = randomBytes(16).toString("hex");
  const queue = await planQueue(c, actor.profileId, input.mode, { missionMode, minutes, skillIds: input.scope?.skillIds, unit: input.scope?.unit, seed, diagnosticBlock, assigned: Boolean(input.assignmentId) });
  const config: SessionConfig = { missionMode, minutes, queue, scope: input.scope ?? null, assignmentId: input.assignmentId, diagnosticBlock };
  const r = await c.query<SessionRow>(
    `INSERT INTO sessions(profile_id, mode, local_date, timezone_snapshot, target_count, config_json) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *, local_date::text`,
    [actor.profileId, input.mode, today, actor.tz, queue.length, config]);
  const s = r.rows[0]!;
  await topUp(c, s);
  return s;
}

type ItemRow = { id: string; position: number; state: string; kind: ItemKind; exercise_id: string; public_json: ExercisePublic; private_json: ExercisePrivate; n_attempts: number; n_hints?: number };

export async function items(c: Queryable, sessionId: string): Promise<ItemRow[]> {
  const r = await c.query<ItemRow>(
    `SELECT si.id, si.position, si.state, si.kind, si.exercise_id, e.public_json, e.private_json,
            (SELECT count(*)::int FROM attempts a WHERE a.session_item_id = si.id) n_attempts,
            (SELECT count(*)::int FROM hint_events h WHERE h.session_item_id = si.id) n_hints
     FROM session_items si JOIN exercises e ON e.id = si.exercise_id WHERE si.session_id = $1 ORDER BY si.position`, [sessionId]);
  return r.rows;
}

/** Consecutive wrong first attempts at the end of the session (for "offer easier"). */
export async function trailingWrong(c: Queryable, sessionId: string): Promise<number> {
  const r = await c.query<{ is_correct: boolean }>(
    `SELECT a.is_correct FROM attempts a JOIN session_items si ON si.id = a.session_item_id WHERE si.session_id = $1 AND a.attempt_no = 1 ORDER BY a.submitted_at DESC LIMIT 5`, [sessionId]);
  let n = 0;
  for (const x of r.rows) { if (x.is_correct) break; n++; }
  return n;
}

/** Keep AHEAD unanswered items generated, following the frozen queue. Remediation items are extra. */
export async function topUp(c: Queryable, s: SessionRow): Promise<void> {
  const all = await items(c, s.id);
  const pending = all.filter((i) => i.state === "pending").length;
  let planned = all.filter((i) => i.kind !== "remediation").length;
  let pos = all.length ? all[all.length - 1]!.position + 1 : 0;
  const queue = s.config_json.queue ?? [];
  const easier = (await trailingWrong(c, s.id)) >= 3 ? -1 : 0;
  const avoid = all.map((i) => i.private_json.fingerprint);
  for (let k = pending; k < AHEAD + 1 && planned < queue.length; k++, planned++, pos++) {
    const q = queue[planned]!;
    const fam = getFamily(q.familyId);
    if (!fam) continue;
    const st = (await loadStates(c, s.profile_id, q.skillId)).get(q.skillId);
    const base = q.level ?? st?.activeLevel ?? 1;
    const level = Math.max(1, Math.min(4, base + (q.levelDelta ?? 0) + (q.level ? 0 : easier))) as Difficulty;
    const { id, ex } = await createExercise(c, s.profile_id, q.familyId, level, { variant: q.variant, avoid });
    avoid.push(ex.fingerprint);
    await c.query("INSERT INTO session_items(session_id, exercise_id, position, kind) VALUES ($1,$2,$3,$4)", [s.id, id, pos, q.kind]);
  }
}

/** Insert a remediation item right after position (isomorphic family, new numbers). */
export async function insertRemediation(c: Queryable, s: SessionRow, afterPosition: number, ex: ExercisePrivate): Promise<void> {
  await c.query("UPDATE session_items SET position = -position - 1 WHERE session_id = $1 AND position > $2", [s.id, afterPosition]);
  await c.query("UPDATE session_items SET position = -position WHERE session_id = $1 AND position < 0", [s.id]);
  const level = Math.max(1, ex.difficulty - 1) as Difficulty;
  const variant = ex.templateKey.split(":")[1];
  const { id } = await createExercise(c, s.profile_id, ex.familyId, level, { variant, avoid: [ex.fingerprint] });
  await c.query("INSERT INTO session_items(session_id, exercise_id, position, kind) VALUES ($1,$2,$3,'remediation')", [s.id, id, afterPosition + 1]);
  await c.query("UPDATE sessions SET target_count = target_count + 1 WHERE id = $1", [s.id]);
}

/** hintCount comes from the ladder, so exercises stored before it existed get it too. */
export const toItemView = (i: ItemRow): ItemView => ({
  itemId: i.id, position: i.position, section: i.kind, state: i.state, attemptsUsed: i.n_attempts, hintsOpened: i.n_hints ?? 0,
  exercise: { ...i.public_json, hintCount: hintLadder(i.private_json).length },
});

export async function view(c: Queryable, sessionId: string, profileId: string): Promise<SessionView> {
  const s = await readSession(c, sessionId, profileId);
  const all = await items(c, s.id);
  const cur = OPEN_STATES.includes(s.state) ? all.find((i) => i.state === "pending") : undefined;
  return {
    sessionId: s.id, mode: s.mode, state: s.state,
    progress: { completed: all.filter((i) => i.state !== "pending").length, target: s.target_count },
    item: cur ? toItemView(cur) : null,
    deadlineAt: s.deadline_at?.toISOString(),
  };
}

export function assertOpen(s: SessionRow): void {
  if (s.state === "paused") throw new Conflict("Esta sesión está en pausa. Reanúdala primero.", "paused");
  if (!["new", "in_progress"].includes(s.state)) throw new Conflict("Esta sesión ya ha terminado.", "session_closed");
}

export async function itemForUpdate(c: Queryable, s: SessionRow, itemId: string): Promise<ItemRow> {
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) throw new NotFound();
  const r = await c.query<ItemRow>(
    `SELECT si.id, si.position, si.state, si.kind, si.exercise_id, e.public_json, e.private_json,
            (SELECT count(*)::int FROM attempts a WHERE a.session_item_id = si.id) n_attempts
     FROM session_items si JOIN exercises e ON e.id = si.exercise_id WHERE si.id = $1 AND si.session_id = $2 FOR UPDATE OF si`, [itemId, s.id]);
  if (!r.rows[0]) throw new NotFound();
  return r.rows[0];
}

const NO_HINTS = ["diagnostic", "exam", "sprint"];

export type HintView = { hint: string; kind: Rung["kind"]; label: string; hintIndex: number; total: number; remaining: number; next: { xpCost: number; losesMastery: boolean } | null };

export async function hint(c: Queryable, s: SessionRow, itemId: string, hintIndex: number): Promise<HintView> {
  assertOpen(s);
  if (NO_HINTS.includes(s.mode)) throw new Conflict("Aquí no hay pistas.", "no_hints");
  const it = await itemForUpdate(c, s, itemId);
  if (!(it.state === "pending" || (it.state === "wrong" && it.n_attempts === 1))) throw new Conflict("Esta pregunta ya está respondida.", "already_answered");
  const ladder = hintLadder(it.private_json);
  const used = Number((await c.query<{ n: string }>("SELECT count(*) n FROM hint_events WHERE session_item_id = $1", [it.id])).rows[0]!.n);
  if (hintIndex < 0 || hintIndex >= ladder.length || hintIndex > used) throw new Conflict("Abre las pistas en orden.", "hint_order");
  await c.query("INSERT INTO hint_events(session_item_id, sequence) VALUES ($1, $2) ON CONFLICT DO NOTHING", [it.id, hintIndex + 1]);
  const opened = Math.max(used, hintIndex + 1);
  const r = ladder[hintIndex]!;
  return { hint: r.text, kind: r.kind, label: r.label, hintIndex, total: ladder.length, remaining: ladder.length - opened, next: nextRungCost(opened, ladder.length) };
}

export async function skip(c: Queryable, s: SessionRow, itemId: string): Promise<SessionView> {
  assertOpen(s);
  if (s.mode === "exam") throw new Conflict("En un examen, pasa a otra pregunta.", "no_skip");
  if (s.mode === "sprint") throw new Conflict("Las preguntas del sprint no se pueden saltar.", "not_skippable");
  const it = await itemForUpdate(c, s, itemId);
  if (it.state !== "pending") throw new Conflict("Esta pregunta ya está respondida.", "already_answered");
  await c.query("UPDATE session_items SET state = 'skipped' WHERE id = $1", [it.id]);
  await c.query("UPDATE sessions SET state = 'in_progress', started_at = COALESCE(started_at, now()) WHERE id = $1", [s.id]);
  await topUp(c, s);
  return view(c, s.id, s.profile_id);
}

export async function setPaused(c: Queryable, s: SessionRow, paused: boolean): Promise<SessionView> {
  if (s.mode === "sprint" || s.mode === "exam") throw new Conflict("Las sesiones cronometradas no se pueden pausar.", "not_pausable");
  if (!OPEN_STATES.includes(s.state)) throw new Conflict("Esta sesión ya ha terminado.", "session_closed");
  await c.query("UPDATE sessions SET state = $2 WHERE id = $1", [s.id, paused ? "paused" : "in_progress"]);
  return view(c, s.id, s.profile_id);
}

/** Review of a finished session: everything private becomes visible only now. */
export async function review(c: Queryable, sessionId: string, profileId: string) {
  const s = await readSession(c, sessionId, profileId);
  if (!["completed", "expired"].includes(s.state)) throw new HttpForbiddenReview();
  const all = await items(c, s.id);
  const atts = await c.query<{ session_item_id: string; attempt_no: number; input_json: unknown; is_correct: boolean; error_tags: string[] }>(
    `SELECT a.session_item_id, a.attempt_no, a.input_json, a.is_correct, a.error_tags FROM attempts a JOIN session_items si ON si.id = a.session_item_id WHERE si.session_id = $1 ORDER BY a.attempt_no`, [s.id]);
  // Exams keep answers per part in exam_answers (graded at hand-in, only the on-time ones) and no attempts.
  const isExam = s.mode === "exam";
  const exam = await c.query<{ session_item_id: string; part_id: string; input_json: unknown }>(
    "SELECT ea.session_item_id, ea.part_id, ea.input_json FROM exam_answers ea JOIN session_items si ON si.id = ea.session_item_id WHERE si.session_id = $1 AND NOT ea.late", [s.id]);
  const slots = isExam ? new Map((await c.query<{ id: string; slot_json: { slotId: string } }>("SELECT id, slot_json FROM session_items WHERE session_id = $1", [s.id])).rows.map((r) => [r.id, r.slot_json.slotId])) : new Map<string, string>();
  const bySlot = isExam ? ((await c.query<{ s: Record<string, { earned: string; max: string }> | null }>("SELECT rubric_json->'bySlot' s FROM exam_results WHERE session_id = $1", [s.id])).rows[0]?.s ?? {}) : {};
  const examInput = (i: ItemRow) => {
    const mine = exam.rows.filter((e) => e.session_item_id === i.id);
    if (!mine.length) return null;
    return i.private_json.answer.kind === "steps" ? { parts: Object.fromEntries(mine.map((e) => [e.part_id, e.input_json])) } : mine[0]!.input_json;
  };
  const summary = s.config_json.summary as { raw: string; max: string; byCriterion: unknown } | undefined;
  return {
    sessionId: s.id, mode: s.mode,
    result: isExam && summary ? { raw: summary.raw, max: summary.max, byCriterion: summary.byCriterion } : undefined,
    items: all.map((i) => {
      const mine = atts.rows.filter((a) => a.session_item_id === i.id);
      const last = mine[mine.length - 1];
      return {
        itemId: i.id, position: i.position, section: i.kind, state: i.state,
        prompt: i.public_json.prompt, math: i.public_json.math, exercise: i.public_json,
        input: isExam ? examInput(i) : last?.input_json ?? null,
        correct: isExam ? i.state === "correct" : last?.is_correct ?? null, firstCorrect: isExam ? i.state === "correct" : mine[0]?.is_correct ?? null,
        points: isExam ? bySlot[slots.get(i.id) ?? ""] : undefined,
        answer: canonicalInput(i.private_json.answer), workedSolution: i.private_json.workedSolution, tags: [...new Set(mine.flatMap((a) => a.error_tags))],
      };
    }),
  };
}

class HttpForbiddenReview extends Conflict {
  constructor() { super("Review opens when the session is finished.", "review_locked"); this.status = 403; }
}
