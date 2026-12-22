import "server-only";
import type { Queryable } from "../db";
import type { Difficulty, ErrorTag } from "@/engine/types";
import { CONCEPTUAL_TAGS } from "@/engine/types";
import { initialSkillState, masteryScore, recentIndependent, type Evidence, type SkillState } from "@/engine/adaptive";
import type { Candidate, Category } from "@/engine/selector";
import { eligibleSkills } from "@/engine/selector";
import { familiesForSkill } from "@/engine/registry";
import { SKILLS, SKILL_BY_ID, type UnitId } from "@/curriculum/skills";
import { rng } from "@/engine/prng";
import "@/engine/families";

export type Settings = { sessionMinutes: number; timerPref: string; enabledUnits: UnitId[]; enabledExtensions: string[]; timezone: string };

export async function loadSettings(c: Queryable, profileId: string): Promise<Settings> {
  const r = await c.query("SELECT session_minutes, timer_pref, enabled_units, enabled_extensions, timezone FROM profile_settings WHERE profile_id = $1", [profileId]);
  const s = r.rows[0];
  return s
    ? { sessionMinutes: s.session_minutes, timerPref: s.timer_pref, enabledUnits: s.enabled_units, enabledExtensions: s.enabled_extensions, timezone: s.timezone }
    : { sessionMinutes: 20, timerPref: "calm", enabledUnits: [], enabledExtensions: [], timezone: "Europe/Madrid" };
}

export function enabledSkillIds(settings: Settings): string[] {
  const units = new Set(settings.enabledUnits);
  return SKILLS.filter((s) => (units.size === 0 || units.has(s.unit)) && (s.enabledDefault || settings.enabledExtensions.includes(s.id))).map((s) => s.id);
}

type StateRow = { skill_id: string; active_level: number; status: string; stage: number; due_at: Date | null; last_review_date: string | null; state_json: { downshiftedFrom?: Difficulty; recoverCount?: number } };

export const rowToState = (r: StateRow): SkillState => ({
  skillId: r.skill_id, activeLevel: r.active_level as Difficulty, status: r.status as SkillState["status"], intervalStage: r.stage,
  dueAt: r.due_at ? r.due_at.toISOString() : null, lastAdvanceDate: r.last_review_date, downshiftedFrom: r.state_json?.downshiftedFrom, recoverCount: r.state_json?.recoverCount ?? 0,
});

export async function loadStates(c: Queryable, profileId: string, skillId?: string): Promise<Map<string, SkillState>> {
  const r = await c.query<StateRow>(
    `SELECT skill_id, active_level, status, stage, due_at, last_review_date::text, state_json FROM skill_state WHERE profile_id = $1 ${skillId ? "AND skill_id = $2" : ""}`,
    skillId ? [profileId, skillId] : [profileId]);
  return new Map(r.rows.map((row) => [row.skill_id, rowToState(row)]));
}

export async function saveState(c: Queryable, profileId: string, s: SkillState, mastery: number, independentN: number): Promise<void> {
  await c.query(
    `INSERT INTO skill_state(profile_id, skill_id, active_level, mastery_cached, independent_n, stage, due_at, last_review_date, status, state_json, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now())
     ON CONFLICT (profile_id, skill_id) DO UPDATE SET active_level=$3, mastery_cached=$4, independent_n=$5, stage=$6, due_at=$7, last_review_date=$8, status=$9, state_json=$10, updated_at=now()`,
    [profileId, s.skillId, s.activeLevel, mastery, independentN, s.intervalStage, s.dueAt, s.lastAdvanceDate, s.status, { downshiftedFrom: s.downshiftedFrom, recoverCount: s.recoverCount }]);
}

/** Learning evidence from first and later attempts in the last 60 days, most recent first. Sprint answers are speed play, not evidence. */
export async function loadEvidence(c: Queryable, profileId: string, skillId?: string): Promise<Evidence[]> {
  const r = await c.query(
    `SELECT e.primary_skill_id skill, e.difficulty, a.is_correct, a.independent, s.local_date::text ld, e.template_key, a.error_tags, a.active_ms, a.submitted_at
     FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id JOIN sessions s ON s.id = si.session_id
     WHERE a.profile_id = $1 AND s.mode <> 'sprint' AND a.submitted_at > now() - interval '60 days' ${skillId ? "AND e.primary_skill_id = $2" : ""}
     ORDER BY a.submitted_at DESC LIMIT 3000`, skillId ? [profileId, skillId] : [profileId]);
  return r.rows.map((x) => ({
    skillId: x.skill, level: x.difficulty, correct: x.is_correct, independent: x.independent, localDate: x.ld, templateKey: x.template_key,
    tags: x.error_tags as ErrorTag[], activeMs: x.active_ms, at: (x.submitted_at as Date).toISOString(),
  }));
}

export const masteryOf = (ev: Evidence[], s: SkillState, nowISO: string) => masteryScore(recentIndependent(ev, s.skillId, s.activeLevel, nowISO));

export function categoryOf(s: SkillState | undefined, mastery: { score: number; calibrating: boolean }, nowISO: string): Category {
  if (!s || s.status === "new" || s.status === "calibrating" || mastery.calibrating) return s?.dueAt && s.dueAt <= nowISO ? "due" : "next";
  if (s.status === "remediation") return "weak";
  if (s.dueAt && s.dueAt <= nowISO) return "due";
  if (s.status === "mastered" || mastery.score >= 75) return "strength";
  return "weak";
}

/** One selector candidate per eligible skill that has a generator family. */
/** `focus`: the guardian's refuerzo list. A focus skill is eligible even before its prerequisites, and boosted until mastered. */
export function buildCandidates(skillIds: string[], states: Map<string, SkillState>, ev: Evidence[], nowISO: string, seed: string, chosen: string[] = [], focus: string[] = []): Candidate[] {
  const r = rng(`cands|${seed}`);
  const eligible = eligibleSkills(states, new Set(skillIds), [...chosen, ...focus.filter((f) => skillIds.includes(f))]);
  const out: Candidate[] = [];
  for (const id of eligible) {
    const fams = familiesForSkill(id);
    if (!fams.length) continue;
    const s = states.get(id) ?? initialSkillState(id);
    const m = masteryOf(ev, s, nowISO);
    const last5 = ev.filter((e) => e.skillId === id).slice(0, 5);
    const conceptual = last5.filter((e) => e.tags.some((t) => CONCEPTUAL_TAGS.includes(t))).length;
    out.push({
      skillId: id, category: categoryOf(states.get(id), m, nowISO), gap: (100 - m.score) / 100,
      overdueDays: s.dueAt ? Math.max(0, (Date.parse(nowISO) - Date.parse(s.dueAt)) / 86_400_000) : 0,
      errorFreq: Math.min(conceptual, 2) / 2, curriculumPriority: SKILL_BY_ID.get(id)?.priority ?? 0.5,
      familyId: r.pick(fams).id, level: s.activeLevel,
      ...(focus.includes(id) && s.status !== "mastered" ? { focus: true } : {}),
    });
  }
  return out;
}
