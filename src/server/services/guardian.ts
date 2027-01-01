import "server-only";
import { UNITS } from "@/curriculum/units";
import type { PoolClient } from "pg";
import type { Queryable } from "../db";
import { BadRequest, Conflict, NotFound } from "../http";
import type { Actor } from "../auth";
import { emailSchema } from "../auth";
import { audit } from "../audit";
import { createSetupToken } from "../tokens";
import { setupLink } from "../bootstrap";
import { canonicalInput } from "@/engine/grading";
import type { ExercisePrivate } from "@/engine/types";
import { CONCEPTUAL_TAGS } from "@/engine/types";
import { DIAGNOSTIC_BLUEPRINT } from "@/engine/diagnostic";
import { localDate } from "@/engine/time";
import { computeStreak } from "@/engine/streak";
import { SKILL_BY_ID, type UnitId } from "@/curriculum/skills";
import { loadEvidence, loadStates } from "./model";
import { alerts, fluency, progress } from "./progress";
import { loadDays } from "./progress-shared";
import { getPaper, listPapers } from "./papers";

export async function listProfiles(c: Queryable, actor: Actor) {
  const r = await c.query(
    `SELECT p.id, p.alias, p.avatar_id, u.email, u.password_hash IS NOT NULL active,
            (SELECT max(a.submitted_at) FROM attempts a WHERE a.profile_id = p.id) last_active
     FROM profiles p JOIN users u ON u.profile_id = p.id WHERE p.family_id = $1 AND NOT p.sandbox ORDER BY p.created_at`, [actor.familyId]);
  const fam = (await c.query("SELECT name, ranking_enabled, timezone, retention_months FROM families WHERE id = $1", [actor.familyId])).rows[0];
  const profiles = [];
  for (const p of r.rows) {
    const streak = computeStreak(await loadDays(c, p.id), localDate(new Date().toISOString(), fam.timezone));
    profiles.push({ profileId: p.id, alias: p.alias, avatarId: p.avatar_id, email: p.email, setupPending: !p.active, lastActive: p.last_active?.toISOString() ?? null, streak: streak.current });
  }
  return { family: { name: fam.name as string, rankingEnabled: fam.ranking_enabled, timezone: fam.timezone, retentionMonths: fam.retention_months }, profiles };
}

export async function createStudent(c: PoolClient, actor: Actor, emailRaw: string, alias: string): Promise<{ profileId: string; link: string }> {
  const email = emailSchema.parse(emailRaw);
  if ((await c.query("SELECT 1 FROM users WHERE email = $1", [email])).rowCount) throw new Conflict("Ya existe una cuenta con este correo.", "email_taken");
  const fam = (await c.query<{ timezone: string }>("SELECT timezone FROM families WHERE id = $1", [actor.familyId])).rows[0]!;
  const p = await c.query<{ id: string }>("INSERT INTO profiles(family_id, alias, timezone) VALUES ($1, $2, $3) RETURNING id", [actor.familyId, alias, fam.timezone]);
  const profileId = p.rows[0]!.id;
  await c.query("INSERT INTO profile_settings(profile_id, timezone) VALUES ($1, $2)", [profileId, fam.timezone]);
  const u = await c.query<{ id: string }>("INSERT INTO users(email, role, family_id, profile_id) VALUES ($1, 'student', $2, $3) RETURNING id", [email, actor.familyId, profileId]);
  await audit(c, actor, "student.created", profileId);
  return { profileId, link: setupLink(await createSetupToken(c, u.rows[0]!.id, "setup")) };
}

const studentUser = async (c: Queryable, profileId: string) => (await c.query<{ id: string; password_hash: string | null }>("SELECT id, password_hash FROM users WHERE profile_id = $1", [profileId])).rows[0]!;

export async function regenerateLink(c: PoolClient, actor: Actor, profileId: string) {
  const u = await studentUser(c, profileId);
  const token = await createSetupToken(c, u.id, u.password_hash ? "reset" : "setup");
  await audit(c, actor, u.password_hash ? "student.reset_link" : "student.setup_link", profileId);
  return { link: setupLink(token), purpose: u.password_hash ? "reset" : "setup" };
}

export async function signOutStudent(c: Queryable, actor: Actor, profileId: string) {
  const u = await studentUser(c, profileId);
  const r = await c.query("DELETE FROM auth_sessions WHERE user_id = $1", [u.id]);
  await audit(c, actor, "student.signed_out", profileId);
  return { revoked: r.rowCount ?? 0 };
}

export type GuardianSettings = { sessionMinutes?: number; shortMinutes?: number; timerPref?: string; enabledUnits?: UnitId[]; timezone?: string; rankingEnabled?: boolean; retentionMonths?: number };

export async function getSettings(c: Queryable, actor: Actor, profileId: string) {
  const s = (await c.query("SELECT * FROM profile_settings WHERE profile_id = $1", [profileId])).rows[0];
  const f = (await c.query("SELECT ranking_enabled, retention_months FROM families WHERE id = $1", [actor.familyId])).rows[0];
  return { sessionMinutes: s.session_minutes, shortMinutes: s.short_minutes, timerPref: s.timer_pref, enabledUnits: s.enabled_units, timezone: s.timezone, sharingOptIn: s.sharing_opt_in, rankingEnabled: f.ranking_enabled, retentionMonths: f.retention_months };
}

export async function updateSettings(c: Queryable, actor: Actor, profileId: string, b: GuardianSettings) {
  // Every unit ticked is stored as the empty list, which means "all units", including ones added later.
  if (b.enabledUnits && UNITS.every((u) => b.enabledUnits!.includes(u.id))) b = { ...b, enabledUnits: [] };
  await c.query(
    `UPDATE profile_settings SET session_minutes = COALESCE($2, session_minutes), short_minutes = COALESCE($3, short_minutes), timer_pref = COALESCE($4, timer_pref),
       enabled_units = COALESCE($5, enabled_units), timezone = COALESCE($6, timezone), updated_at = now() WHERE profile_id = $1`,
    [profileId, b.sessionMinutes ?? null, b.shortMinutes ?? null, b.timerPref ?? null, b.enabledUnits ?? null, b.timezone ?? null]);
  if (b.timezone) await c.query("UPDATE profiles SET timezone = $2 WHERE id = $1", [profileId, b.timezone]);
  if (b.rankingEnabled !== undefined || b.retentionMonths !== undefined)
    await c.query("UPDATE families SET ranking_enabled = COALESCE($2, ranking_enabled), retention_months = COALESCE($3, retention_months) WHERE id = $1", [actor.familyId, b.rankingEnabled ?? null, b.retentionMonths ?? null]);
  await audit(c, actor, "settings.updated", profileId);
  return getSettings(c, actor, profileId);
}

/** Delete a profile and everything it owns (cascade). Requires the alias typed exactly. */
export async function deleteProfile(c: Queryable, actor: Actor, profileId: string, confirmAlias: string) {
  const p = (await c.query<{ alias: string }>("SELECT alias FROM profiles WHERE id = $1 AND family_id = $2 AND NOT sandbox", [profileId, actor.familyId])).rows[0];
  if (!p) throw new NotFound();
  if (p.alias !== confirmAlias) throw new BadRequest("Escribe el nombre exactamente igual para confirmar.", "confirm_mismatch");
  await c.query("DELETE FROM profiles WHERE id = $1", [profileId]);
  await audit(c, actor, "student.deleted", null);
  return { deleted: true };
}

export async function resetDiagnostic(c: Queryable, actor: Actor, profileId: string) {
  await c.query("INSERT INTO diagnostic_baselines(profile_id, session_id) VALUES ($1, NULL)", [profileId]);
  await c.query("UPDATE profile_settings SET updated_at = now() WHERE profile_id = $1", [profileId]);
  await audit(c, actor, "diagnostic.reset", profileId);
  return { reset: true };
}

export async function listAssignments(c: Queryable, actor: Actor, profileId?: string) {
  const r = await c.query(
    `SELECT a.id, a.profile_id, a.scope_json, a.due_date::text due_date, a.state, a.source, a.created_at FROM assignments a JOIN profiles p ON p.id = a.profile_id
     WHERE p.family_id = $1 AND NOT p.sandbox AND ($2::uuid IS NULL OR a.profile_id = $2::uuid) ORDER BY a.created_at DESC LIMIT 100`, [actor.familyId, profileId ?? null]);
  const names = new Map((await listPapers(c, actor.familyId)).papers.map((p) => [p.id, p.name]));
  return {
    assignments: r.rows.map((a) => ({
      id: a.id, profileId: a.profile_id, skillIds: a.scope_json.skillIds ?? [], label: a.scope_json.label ?? null, dueDate: a.due_date, state: a.state, source: a.source,
      paperId: a.scope_json.paperId ?? null, paperName: a.scope_json.paperId ? names.get(a.scope_json.paperId) ?? a.scope_json.paperName ?? "Exam" : null, timed: a.scope_json.timed ?? null,
    })),
  };
}

/** Assign an exam paper; the guardian's timer choice is binding when the student starts it. */
export async function createPaperAssignment(c: Queryable, actor: Actor, profileId: string, paperId: string, timed: boolean, dueDate: string | null, label: string | null) {
  const p = await getPaper(c, actor.familyId, paperId);
  const r = await c.query<{ id: string }>("INSERT INTO assignments(guardian_id, profile_id, scope_json, due_date) VALUES ($1,$2,$3,$4) RETURNING id",
    [actor.userId, profileId, { paperId: p.id, paperName: p.name, minutes: p.minutes, timed, label }, dueDate]);
  await audit(c, actor, "assignment.created", r.rows[0]!.id);
  return { id: r.rows[0]!.id };
}

export async function createAssignment(c: Queryable, actor: Actor, profileId: string, skillIds: string[], dueDate: string | null, label: string | null) {
  const valid = skillIds.filter((s) => SKILL_BY_ID.has(s));
  if (!valid.length) throw new BadRequest("Elige al menos una habilidad.");
  const r = await c.query<{ id: string }>("INSERT INTO assignments(guardian_id, profile_id, scope_json, due_date) VALUES ($1,$2,$3,$4) RETURNING id", [actor.userId, profileId, { skillIds: valid, label }, dueDate]);
  await audit(c, actor, "assignment.created", r.rows[0]!.id);
  return { id: r.rows[0]!.id };
}

export async function setAssignmentState(c: Queryable, actor: Actor, id: string, state: "open" | "done" | "cancelled") {
  const r = await c.query("UPDATE assignments a SET state = $3 FROM profiles p WHERE a.id = $1 AND p.id = a.profile_id AND p.family_id = $2 AND NOT p.sandbox", [id, actor.familyId, state]);
  if (!r.rowCount) throw new NotFound();
  await audit(c, actor, `assignment.${state}`, id);
  return { id, state };
}

export async function listNotes(c: Queryable, profileId: string) {
  const r = await c.query("SELECT id, text, created_at FROM guardian_notes WHERE profile_id = $1 ORDER BY created_at DESC LIMIT 100", [profileId]);
  return { notes: r.rows.map((n) => ({ id: n.id, text: n.text, createdAt: n.created_at.toISOString() })) };
}

export async function addNote(c: Queryable, actor: Actor, profileId: string, text: string) {
  const r = await c.query<{ id: string }>("INSERT INTO guardian_notes(profile_id, guardian_id, text) VALUES ($1,$2,$3) RETURNING id", [profileId, actor.userId, text]);
  await audit(c, actor, "note.created", r.rows[0]!.id);
  return { id: r.rows[0]!.id };
}

/** Full guardian report: progress plus assisted/independent split, error families, item detail, diagnostic comparison and alerts. */
export async function report(c: Queryable, actor: Actor, profileId: string) {
  const tz = (await c.query<{ timezone: string }>("SELECT timezone FROM profiles WHERE id = $1", [profileId])).rows[0]!.timezone;
  const base = await progress(c, profileId, tz);
  const ev = await loadEvidence(c, profileId);
  const states = await loadStates(c, profileId);
  const items = (await c.query<{ submitted_at: Date; attempt_no: number; is_correct: boolean; independent: boolean; hint_count: number; input_json: unknown; error_tags: string[]; private_json: ExercisePrivate; result_json: { parts?: Record<string, { correct: boolean }> }; mode: string }>(
    `SELECT a.submitted_at, a.attempt_no, a.is_correct, a.independent, a.hint_count, a.input_json, a.error_tags, e.private_json, a.result_json, s.mode
     FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id JOIN sessions s ON s.id = si.session_id
     WHERE a.profile_id = $1 ORDER BY a.submitted_at DESC LIMIT 60`, [profileId])).rows;
  const first = ev.filter((e) => e.localDate >= localDate(new Date(Date.now() - 30 * 86_400_000).toISOString(), tz));
  const conceptualFamilies: Record<string, number> = {};
  for (const e of first) for (const t of e.tags) if (CONCEPTUAL_TAGS.includes(t)) { const k = e.templateKey.split(":")[0]!; conceptualFamilies[k] = (conceptualFamilies[k] ?? 0) + 1; }
  const activeMs = (d: number) => (base.calendar, ev.filter((e) => Date.now() - Date.parse(e.at) < d * 86_400_000).reduce((s, e) => s + e.activeMs, 0));
  const diagSkills = [...new Set(DIAGNOSTIC_BLUEPRINT.map((b) => b.skillId))];
  const diagAttempts = (await c.query<{ skill: string; is_correct: boolean }>(
    `SELECT e.primary_skill_id skill, a.is_correct FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id JOIN sessions s ON s.id = si.session_id
     WHERE a.profile_id = $1 AND s.mode = 'diagnostic' AND a.attempt_no = 1`, [profileId])).rows;
  const diagnosticComparison = diagSkills.map((id) => {
    const d = diagAttempts.filter((a) => a.skill === id);
    const recent = ev.filter((e) => e.skillId === id && e.independent).slice(0, 10);
    return { skillId: id, name: SKILL_BY_ID.get(id)?.name ?? id, diagnostic: d.length ? d.filter((a) => a.is_correct).length / d.length : null, recent: recent.length ? recent.filter((e) => e.correct).length / recent.length : null, recentN: recent.length };
  }).filter((x) => x.diagnostic !== null || x.recentN > 0);
  const exams = (await c.query("SELECT blueprint_id, attempt_index, raw_points, max_points, rubric_json, graded_at FROM exam_results WHERE profile_id = $1 ORDER BY graded_at DESC LIMIT 10", [profileId])).rows;
  return {
    ...base,
    counts: { independent: first.filter((e) => e.independent).length, assisted: first.filter((e) => !e.independent).length },
    exams: exams.map((e) => ({ blueprintId: e.blueprint_id, paperName: (e.rubric_json.paperName as string | null | undefined) ?? null, attemptIndex: e.attempt_index, raw: e.raw_points, max: e.max_points, byCriterion: e.rubric_json.byCriterion, gradedAt: e.graded_at.toISOString() })),
    conceptualFamilies,
    items: items.map((i) => ({
      at: i.submitted_at.toISOString(), mode: i.mode, prompt: i.private_json.prompt, input: i.input_json, correct: i.is_correct, independent: i.independent, hints: i.hint_count,
      tags: i.error_tags, answer: canonicalInput(i.private_json.answer), solution: i.private_json.workedSolution,
      firstWrongStep: i.result_json?.parts ? (Object.entries(i.result_json.parts).find(([, p]) => !p.correct)?.[0] ?? null) : null,
    })),
    speed: fluency(ev).filter((f) => f.median !== null),
    activeTime: { d7Ms: activeMs(7), d30Ms: activeMs(30) },
    concepts: {
      recovered: [...states.values()].filter((s) => s.recoverCount > 0).map((s) => s.skillId),
      stalled: [...states.values()].filter((s) => s.status === "remediation").map((s) => s.skillId),
    },
    diagnosticComparison,
    alerts: await alerts(c, profileId),
  };
}
