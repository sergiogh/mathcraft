import "server-only";
import type { PoolClient } from "pg";
import { ZodError } from "zod";
import type { Queryable } from "../db";
import { BadRequest, Conflict, NotFound } from "../http";
import type { Actor } from "../auth";
import { audit } from "../audit";
import { BLUEPRINTS, buildExam, getBlueprint, isBlueprintId, type Criterion } from "@/engine/exams";
import { parseCustomQuestion, customExercise, CustomQuestionError, CUSTOM_FAMILY, type CustomQuestion, type CustomAnswer } from "@/engine/custom";
import { instantiate } from "@/engine/registry";
import "@/engine/families";
import type { ExercisePrivate } from "@/engine/types";
import { expandPaper, parsePaperSlots, questionCount, type PaperSlot } from "@/engine/papers";
import type { Difficulty } from "@/engine/types";
import type { UnitId } from "@/curriculum/skills";
import type { Q } from "@/math/rational";

export const CUSTOM_PREFIX = "custom:";
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Built-in papers offered to guardians and students (the diagnostic is internal). */
export const BUILT_IN = BLUEPRINTS.filter((b) => b.id !== "diagnostic15");

export type StoredQuestion = CustomQuestion & { id: string };
export type PaperSummary = { id: string; name: string; minutes: number; questions: number; custom: boolean };

const customUuid = (paperId: string): string | null => {
  if (!paperId.startsWith(CUSTOM_PREFIX)) return null;
  const id = paperId.slice(CUSTOM_PREFIX.length);
  return GUID.test(id) ? id.toLowerCase() : null;
};

/** One spelling per paper, so assignments, resumes and results always match. */
export const normalizePaperId = (paperId: string): string => {
  const uuid = customUuid(paperId);
  return uuid ? CUSTOM_PREFIX + uuid : paperId;
};

function badInput(e: unknown): never {
  if (e instanceof CustomQuestionError) throw new BadRequest(e.message, "invalid_question");
  if (e instanceof ZodError) throw new BadRequest(e.issues[0]?.message ?? "Petición no válida.", "invalid_paper");
  throw e;
}

// ---------- questions ----------

type QRow = { id: string; skill_id: string; level: number; prompt: string; answer_json: CustomAnswer; worked_solution: string[]; created_at: Date };
const toQuestion = (r: QRow): StoredQuestion => ({ id: r.id, skillId: r.skill_id, level: r.level as 1 | 2 | 3, prompt: r.prompt, answer: r.answer_json, workedSolution: r.worked_solution });

export async function listQuestions(c: Queryable, familyId: string) {
  const r = await c.query<QRow>("SELECT * FROM custom_questions WHERE family_id = $1 AND archived_at IS NULL ORDER BY created_at DESC LIMIT 500", [familyId]);
  return { questions: r.rows.map((x) => ({ ...toQuestion(x), createdAt: x.created_at.toISOString() })) };
}

export async function getQuestion(c: Queryable, familyId: string, id: string): Promise<StoredQuestion> {
  if (!GUID.test(id)) throw new NotFound();
  const r = await c.query<QRow>("SELECT * FROM custom_questions WHERE id = $1 AND family_id = $2 AND archived_at IS NULL", [id, familyId]);
  if (!r.rows[0]) throw new NotFound();
  return toQuestion(r.rows[0]);
}

export async function createQuestion(c: Queryable, actor: Actor, raw: unknown) {
  let q: CustomQuestion;
  try { q = parseCustomQuestion(raw); } catch (e) { badInput(e); }
  const r = await c.query<{ id: string }>(
    "INSERT INTO custom_questions(family_id, skill_id, level, prompt, answer_json, worked_solution) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
    [actor.familyId, q.skillId, q.level, q.prompt, q.answer, q.workedSolution]);
  await audit(c, actor, "question.created", r.rows[0]!.id);
  return { id: r.rows[0]!.id };
}

export async function updateQuestion(c: Queryable, actor: Actor, id: string, raw: unknown) {
  await getQuestion(c, actor.familyId, id);
  let q: CustomQuestion;
  try { q = parseCustomQuestion(raw); } catch (e) { badInput(e); }
  await c.query("UPDATE custom_questions SET skill_id = $3, level = $4, prompt = $5, answer_json = $6, worked_solution = $7, updated_at = now() WHERE id = $1 AND family_id = $2",
    [id, actor.familyId, q.skillId, q.level, q.prompt, q.answer, q.workedSolution]);
  await audit(c, actor, "question.updated", id);
  return { id };
}

export async function archiveQuestion(c: Queryable, actor: Actor, id: string) {
  await getQuestion(c, actor.familyId, id);
  await c.query("UPDATE custom_questions SET archived_at = now() WHERE id = $1", [id]);
  await audit(c, actor, "question.archived", id);
  return { id, archived: true };
}

// ---------- papers ----------

type PRow = { id: string; name: string; minutes: number; slots_json: PaperSlot[]; created_at: Date };

export async function listPapers(c: Queryable, familyId: string): Promise<{ papers: PaperSummary[] }> {
  const r = await c.query<PRow>("SELECT id, name, minutes, slots_json, created_at FROM custom_papers WHERE family_id = $1 AND archived_at IS NULL ORDER BY created_at DESC LIMIT 200", [familyId]);
  return {
    papers: [
      ...r.rows.map((p) => ({ id: CUSTOM_PREFIX + p.id, name: p.name, minutes: p.minutes, questions: questionCount(p.slots_json), custom: true })),
      ...BUILT_IN.map((b) => ({ id: b.id, name: b.name, minutes: b.minutes, questions: b.slots.length, custom: false })),
    ],
  };
}

export type PaperDetail = PaperSummary & { slots: PaperSlot[] | null };

/** A paper visible to this family. Another family's paper is indistinguishable from a missing one. */
export async function getPaper(c: Queryable, familyId: string, paperId: string): Promise<PaperDetail> {
  const uuid = customUuid(paperId);
  if (uuid) {
    const p = (await c.query<PRow>("SELECT id, name, minutes, slots_json, created_at FROM custom_papers WHERE id = $1 AND family_id = $2 AND archived_at IS NULL", [uuid, familyId])).rows[0];
    if (!p) throw new NotFound();
    return { id: CUSTOM_PREFIX + p.id, name: p.name, minutes: p.minutes, questions: questionCount(p.slots_json), custom: true, slots: p.slots_json };
  }
  if (!isBlueprintId(paperId)) throw new NotFound();
  const b = getBlueprint(paperId);
  return { id: b.id, name: b.name, minutes: b.minutes, questions: b.slots.length, custom: false, slots: null };
}

type PaperBody = { name: string; minutes: number; slots: unknown };

async function validPaper(c: Queryable, familyId: string, b: PaperBody): Promise<PaperSlot[]> {
  let slots: PaperSlot[];
  try { slots = parsePaperSlots(b.slots); } catch (e) { badInput(e); }
  const ids = [...new Set(slots.flatMap((s) => (s.kind === "question" ? [s.questionId] : [])))];
  if (ids.length) {
    const r = await c.query("SELECT id FROM custom_questions WHERE id = ANY($1::uuid[]) AND family_id = $2 AND archived_at IS NULL", [ids, familyId]);
    if (r.rowCount !== ids.length) throw new NotFound("Una de las preguntas no existe.");
  }
  return slots;
}

export async function createPaper(c: Queryable, actor: Actor, b: PaperBody) {
  const slots = await validPaper(c, actor.familyId, b);
  const r = await c.query<{ id: string }>("INSERT INTO custom_papers(family_id, name, minutes, slots_json) VALUES ($1,$2,$3,$4) RETURNING id", [actor.familyId, b.name, b.minutes, JSON.stringify(slots)]);
  await audit(c, actor, "paper.created", r.rows[0]!.id);
  return { id: CUSTOM_PREFIX + r.rows[0]!.id };
}

async function customOf(c: Queryable, familyId: string, paperId: string): Promise<string> {
  const uuid = customUuid(paperId);
  if (!uuid) throw new NotFound();
  const r = await c.query("SELECT 1 FROM custom_papers WHERE id = $1 AND family_id = $2 AND archived_at IS NULL", [uuid, familyId]);
  if (!r.rowCount) throw new NotFound();
  return uuid;
}

export async function updatePaper(c: Queryable, actor: Actor, paperId: string, b: PaperBody) {
  const uuid = await customOf(c, actor.familyId, paperId);
  const slots = await validPaper(c, actor.familyId, b);
  await c.query("UPDATE custom_papers SET name = $2, minutes = $3, slots_json = $4, updated_at = now() WHERE id = $1", [uuid, b.name, b.minutes, JSON.stringify(slots)]);
  await audit(c, actor, "paper.updated", uuid);
  return { id: paperId };
}

export async function archivePaper(c: Queryable, actor: Actor, paperId: string) {
  const uuid = await customOf(c, actor.familyId, paperId);
  await c.query("UPDATE custom_papers SET archived_at = now() WHERE id = $1", [uuid]);
  await c.query("UPDATE assignments a SET state = 'cancelled' FROM profiles p WHERE p.id = a.profile_id AND p.family_id = $1 AND a.state = 'open' AND a.scope_json->>'paperId' = $2", [actor.familyId, paperId]);
  await audit(c, actor, "paper.archived", uuid);
  return { id: paperId, archived: true };
}

// ---------- building an exam ----------

export type ExamSlot = { id: string; criterion: Criterion; points: Q; seed: string; familyId: string; level: Difficulty; variant?: string; question?: StoredQuestion };
export type ResolvedPaper = { paperId: string; name: string; minutes: number; slots: ExamSlot[] };

/** Freeze a paper into concrete slots. Built-ins honour the enabled units; custom papers are taken as the guardian built them. */
export async function resolvePaper(c: Queryable, familyId: string, paperId: string, enabledUnits: UnitId[], seed: string): Promise<ResolvedPaper> {
  const p = await getPaper(c, familyId, paperId);
  if (!p.custom) {
    const exam = buildExam(getBlueprint(p.id as Parameters<typeof getBlueprint>[0]), enabledUnits, seed);
    return { paperId: p.id, name: p.name, minutes: exam.minutes, slots: exam.slots };
  }
  const expanded = expandPaper(p.slots!, seed);
  const ids = [...new Set(expanded.flatMap((s) => (s.kind === "question" ? [s.questionId] : [])))];
  const qs = new Map<string, StoredQuestion>();
  if (ids.length) {
    const r = await c.query<QRow>("SELECT * FROM custom_questions WHERE id = ANY($1::uuid[]) AND family_id = $2 AND archived_at IS NULL", [ids, familyId]);
    for (const row of r.rows) qs.set(row.id, toQuestion(row));
    if (qs.size !== ids.length) throw new Conflict("Este examen usa una pregunta que se ha eliminado. Pide al tutor que lo actualice.", "paper_outdated");
  }
  return {
    paperId: p.id, name: p.name, minutes: p.minutes,
    slots: expanded.map((s) => s.kind === "question"
      ? { id: s.id, criterion: s.criterion, points: s.points, seed: s.seed, familyId: CUSTOM_FAMILY, level: qs.get(s.questionId)!.level, question: qs.get(s.questionId)! }
      : { id: s.id, criterion: s.criterion, points: s.points, seed: s.seed, familyId: s.familyId, level: s.level }),
  };
}

/** A sample of the paper with answers, generated in memory for the guardian. Nothing is stored. */
export async function previewPaper(c: Queryable, familyId: string, paperId: string, sample: number): Promise<{ paper: PaperDetail; items: { slot: ExamSlot; ex: ExercisePrivate }[] }> {
  const paper = await getPaper(c, familyId, paperId);
  const seed = `preview|${paperId}|${sample}`;
  let resolved: ResolvedPaper;
  try { resolved = await resolvePaper(c, familyId, paperId, [], seed); } catch (e) { if (e instanceof Conflict) return { paper, items: [] }; throw e; }
  return { paper, items: resolved.slots.map((slot) => ({ slot, ex: slot.question ? customExercise(slot.question, slot.seed) : instantiate(slot.familyId, slot.level, slot.seed, slot.variant) })) };
}

/** Display name for a paper id, for result lists (custom names are snapshotted on the result). */
export const builtInName = (id: string) => BLUEPRINTS.find((b) => b.id === id)?.name;

// ---------- guardian practice profile ----------

export const SANDBOX_ALIAS = "Práctica del tutor";

/** Create the guardian's private practice profile once and attach it to the guardian's user. */
export async function ensureSandbox(c: PoolClient, actor: Actor): Promise<{ profileId: string }> {
  const cur = (await c.query<{ sandbox_profile_id: string | null }>("SELECT sandbox_profile_id FROM users WHERE id = $1 FOR UPDATE", [actor.userId])).rows[0];
  if (cur?.sandbox_profile_id) return { profileId: cur.sandbox_profile_id };
  const tz = (await c.query<{ timezone: string }>("SELECT timezone FROM families WHERE id = $1", [actor.familyId])).rows[0]!.timezone;
  const p = await c.query<{ id: string }>("INSERT INTO profiles(family_id, alias, sandbox, timezone) VALUES ($1, $2, true, $3) RETURNING id", [actor.familyId, SANDBOX_ALIAS, tz]);
  const profileId = p.rows[0]!.id;
  await c.query("INSERT INTO profile_settings(profile_id, timezone) VALUES ($1, $2)", [profileId, tz]);
  await c.query("UPDATE users SET sandbox_profile_id = $2 WHERE id = $1", [actor.userId, profileId]);
  await audit(c, actor, "sandbox.created", profileId);
  return { profileId };
}
