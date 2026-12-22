import "server-only";
import type { Queryable } from "../db";
import type { Difficulty } from "@/engine/types";
import { effectiveStatus, globalMastery, initialSkillState, repeatedConceptualTag, type Evidence } from "@/engine/adaptive";
import { medianSeconds, correctPerMinute } from "@/engine/speed";
import { computeStreak } from "@/engine/streak";
import { levelFromXp, rankFor } from "@/engine/xp";
import { localDate, addDays } from "@/engine/time";
import { SKILL_BY_ID } from "@/curriculum/skills";
import { LESSONS } from "@/engine/lessons";
import type { ErrorTag } from "@/engine/types";
import { CHALLENGES } from "@/curriculum/challenges";
import { enabledSkillIds, loadEvidence, loadSettings, loadStates, masteryOf } from "./model";
import { loadDays } from "./progress-shared";

const acc = (ev: Evidence[]) => {
  const ind = ev.filter((e) => e.independent);
  return { accuracy: ind.length ? Math.round((ind.filter((e) => e.correct).length / ind.length) * 100) / 100 : null, n: ind.length };
};
const familyOf = (e: Evidence) => e.templateKey.split(":")[0]!;

/** Per family and level: median seconds of independent correct answers (null under 10), per-minute rate, trend early→late. */
export function fluency(ev: Evidence[]) {
  const groups = new Map<string, Evidence[]>();
  for (const e of ev) { const k = `${familyOf(e)}|${e.level}`; groups.set(k, [...(groups.get(k) ?? []), e]); }
  return [...groups.entries()].map(([k, xs]) => {
    const [familyId, lvl] = k.split("|") as [string, string];
    const level = Number(lvl) as Difficulty;
    const sorted = [...xs].sort((a, b) => (a.at < b.at ? -1 : 1));
    const half = Math.floor(sorted.length / 2);
    const early = medianSeconds(sorted.slice(0, half), familyId, level), late = medianSeconds(sorted.slice(half), familyId, level);
    return {
      familyId, level, median: medianSeconds(xs, familyId, level), perMinute: correctPerMinute(xs.filter((e) => e.independent)),
      samples: xs.filter((e) => e.correct && e.independent).length, trend: early !== null && late !== null ? Math.round(((late - early) / early) * 100) / 100 : null,
    };
  }).sort((a, b) => a.familyId.localeCompare(b.familyId) || a.level - b.level);
}

export async function progress(c: Queryable, profileId: string, tz: string) {
  const now = new Date().toISOString();
  const today = localDate(now, tz);
  const [settings, states, ev] = [await loadSettings(c, profileId), await loadStates(c, profileId), await loadEvidence(c, profileId)];
  const enabled = enabledSkillIds(settings);
  const since = (d: number) => ev.filter((e) => e.localDate > addDays(today, -d));
  const mastery = enabled.map((id) => {
    const s = states.get(id) ?? initialSkillState(id);
    const m = masteryOf(ev, s, now);
    const last = ev.find((e) => e.skillId === id && e.independent && e.correct);
    return { skillId: id, name: SKILL_BY_ID.get(id)!.name, unit: SKILL_BY_ID.get(id)!.unit, level: s.activeLevel, score: m.score, calibrating: m.calibrating,
      lastIndependentCorrect: last?.at ?? null, dueAt: s.dueAt, status: states.has(id) ? effectiveStatus(s, ev, now) : "new" };
  });
  const exams = (await c.query<{ rubric_json: { byCriterion: Record<string, { points: string; max: string }> } }>(
    "SELECT er.rubric_json FROM exam_results er WHERE er.profile_id = $1 ORDER BY er.graded_at DESC LIMIT 5", [profileId])).rows;
  const transfer: Record<string, { points: number; max: number }> = { A: { points: 0, max: 0 }, B: { points: 0, max: 0 }, C: { points: 0, max: 0 }, D: { points: 0, max: 0 } };
  const num = (s: string) => { const [n, d] = s.split("/"); return Number(n) / Number(d ?? 1); };
  for (const e of exams) for (const [k, v] of Object.entries(e.rubric_json.byCriterion)) { transfer[k]!.points += num(v.points); transfer[k]!.max += num(v.max); }
  const g = globalMastery([...states.values()], ev, enabled, now);
  const days = await loadDays(c, profileId);
  const streak = computeStreak(days, today);
  const xp = Number((await c.query<{ n: string }>("SELECT COALESCE(sum(points),0) n FROM xp_events WHERE profile_id = $1", [profileId])).rows[0]!.n);
  const level = levelFromXp(xp);
  // only the current version of each challenge: an older version's best is a different game
  const records = (await c.query<{ challenge_id: string; challenge_version: number; duration: number; score: number; achieved_at: Date }>("SELECT challenge_id, challenge_version, duration, score, achieved_at FROM personal_bests WHERE profile_id = $1", [profileId])).rows
    .filter((r) => CHALLENGES.find((x) => x.id === r.challenge_id)?.version === r.challenge_version)
    .map((r) => ({ challengeId: r.challenge_id, name: CHALLENGES.find((x) => x.id === r.challenge_id)?.name ?? r.challenge_id, duration: r.duration, score: r.score, achievedAt: r.achieved_at.toISOString() }));
  const weakest = mastery.filter((m) => m.status === "remediation" || (!m.calibrating && m.score < 75)).sort((a, b) => a.score - b.score)[0];
  const horizon = new Date(Date.now() + 7 * 86_400_000).toISOString();
  return {
    today: acc(since(1)), d7: acc(since(7)), d30: acc(since(30)), fluency: fluency(ev), mastery,
    transfer, globalIndex: g.index, coverage: g.coverage, streak, xp, level, rank: rankFor(level).name, records,
    calendar: days.filter((d) => d.localDate > addDays(today, -35)).sort((a, b) => (a.localDate < b.localDate ? -1 : 1)),
    nextGoal: weakest ? `Refuerza: ${weakest.name}` : "Mantén tu misión diaria",
    upcomingReviews: mastery.filter((m) => m.dueAt && m.dueAt <= horizon).sort((a, b) => (a.dueAt! < b.dueAt! ? -1 : 1)).map((m) => ({ skillId: m.skillId, name: m.name, dueAt: m.dueAt })),
  };
}

export async function history(c: Queryable, profileId: string) {
  const r = await c.query(
    `SELECT s.id, s.mode, s.state, s.local_date::text local_date, s.completed_at, s.challenge_id,
            (SELECT count(*)::int FROM attempts a JOIN session_items si ON si.id = a.session_item_id WHERE si.session_id = s.id AND a.attempt_no = 1) answered,
            (SELECT count(*)::int FROM attempts a JOIN session_items si ON si.id = a.session_item_id WHERE si.session_id = s.id AND a.attempt_no = 1 AND a.is_correct) correct,
            s.config_json->'summary' summary
     FROM sessions s WHERE s.profile_id = $1 AND s.state IN ('completed','expired','in_progress','paused') ORDER BY s.created_at DESC LIMIT 40`, [profileId]);
  return { sessions: r.rows.map((x) => ({ sessionId: x.id, mode: x.mode, state: x.state, localDate: x.local_date, completedAt: x.completed_at?.toISOString() ?? null,
    answered: x.answered, correct: x.correct, xp: x.summary?.xp ?? null, grade10: x.summary?.grade10 ?? null, score: x.mode === "sprint" ? x.summary?.score ?? null : null })) };
}

/** Guardian alerts per §: repeated conceptual error, stall, low accuracy, overdue review. */
export async function alerts(c: Queryable, profileId: string) {
  const now = new Date().toISOString();
  const [states, ev] = [await loadStates(c, profileId), await loadEvidence(c, profileId)];
  const out: { kind: string; skillId: string; detail: string }[] = [];
  for (const s of states.values()) {
    const name = SKILL_BY_ID.get(s.skillId)?.name ?? s.skillId;
    const tag = repeatedConceptualTag(ev, s.skillId);
    if (tag) out.push({ kind: "repeated_error", skillId: s.skillId, detail: `${name}: el mismo error de concepto («${LESSONS[tag as ErrorTag]?.title ?? tag}») dos veces en las últimas 5 respuestas` });
    const ind = ev.filter((e) => e.skillId === s.skillId && e.independent).slice(0, 10);
    if (ind.length >= 10 && ind.filter((e) => e.correct).length / ind.length < 0.7) out.push({ kind: "low_accuracy", skillId: s.skillId, detail: `${name}: menos de un 70 % de aciertos en las últimas 10 respuestas` });
    if (s.dueAt && Date.parse(now) - Date.parse(s.dueAt) > 7 * 86_400_000) out.push({ kind: "review_overdue", skillId: s.skillId, detail: `${name}: repaso atrasado más de 7 días` });
    if (s.status === "remediation") {
      const sessions = await c.query<{ n: string }>(
        `SELECT count(DISTINCT si.session_id) n FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id
         JOIN skill_state st ON st.profile_id = a.profile_id AND st.skill_id = e.primary_skill_id
         WHERE a.profile_id = $1 AND e.primary_skill_id = $2 AND a.submitted_at > st.updated_at - interval '30 days'`, [profileId, s.skillId]);
      if (Number(sessions.rows[0]!.n) >= 3) out.push({ kind: "stalled", skillId: s.skillId, detail: `${name}: sigue en refuerzo tras 3 sesiones` });
    }
  }
  return out;
}

