import "server-only";
import type { Queryable } from "../db";
import { Conflict } from "../http";
import type { ErrorTag } from "@/engine/types";
import { CONCEPTUAL_TAGS } from "@/engine/types";
import { XP, rankingXpAllowance } from "@/engine/xp";
import { STREAK_MIN_QUESTIONS } from "@/engine/mission";
import { SKILL_BY_ID } from "@/curriculum/skills";
import { localDate } from "@/engine/time";
import { OPEN_STATES, type SessionRow } from "./sessions";
import { awardBadges, streakFor } from "./progress-shared";
import { enabledSkillIds, loadSettings } from "./model";

export type Summary = {
  accuracyIndependent: number | null; answered: number; correctedConcepts: ErrorTag[]; xp: number; record?: unknown;
  badges: { code: string; name: string; description: string }[]; nextGoal: string; streak: { current: number; best: number; freezesAvailable: number }; countsForStreak: boolean;
};

/** Close a practice-type session once. Calling again returns the stored summary. */
export async function finishSession(c: Queryable, s: SessionRow): Promise<Summary> {
  if (s.state === "completed" && s.config_json.summary) return s.config_json.summary as Summary;
  if (!OPEN_STATES.includes(s.state)) throw new Conflict("Esta sesión está cerrada.", "session_closed");
  // Finishing the practice of a guardian assignment, with at least one answer, completes it.
  if (s.config_json.assignmentId) await c.query(
    "UPDATE assignments SET state = 'done' WHERE id = $1 AND profile_id = $2 AND state = 'open' AND EXISTS (SELECT 1 FROM attempts a JOIN session_items si ON si.id = a.session_item_id WHERE si.session_id = $3)",
    [s.config_json.assignmentId, s.profile_id, s.id]);
  const atts = (await c.query<{ attempt_no: number; is_correct: boolean; independent: boolean; error_tags: ErrorTag[]; item: string; skill: string }>(
    `SELECT a.attempt_no, a.is_correct, a.independent, a.error_tags, si.id item, e.primary_skill_id skill
     FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id WHERE si.session_id = $1 ORDER BY a.submitted_at`, [s.id])).rows;
  const first = atts.filter((a) => a.attempt_no === 1);
  const indep = first.filter((a) => a.independent);
  const corrected = new Set<ErrorTag>();
  atts.forEach((a, i) => {
    if (a.is_correct) return;
    const later = atts.slice(i + 1).some((b) => b.is_correct && b.skill === a.skill);
    if (later) for (const t of a.error_tags) if (CONCEPTUAL_TAGS.includes(t)) corrected.add(t);
  });
  // Credit goes to the civil day of the finish, never to a past day. A mission begun on an earlier day
  // (midnight crossing, resumed next day) counts only if it got answers today, so answers cannot be banked.
  const today = localDate(new Date().toISOString(), s.timezone_snapshot);
  const answeredToday = today === s.local_date || Boolean((await c.query(
    `SELECT 1 FROM attempts a JOIN session_items si ON si.id = a.session_item_id WHERE si.session_id = $1 AND (a.submitted_at AT TIME ZONE $2)::date = $3::date LIMIT 1`,
    [s.id, s.timezone_snapshot, today])).rowCount);
  const countsForStreak = s.mode === "mission" && answeredToday && first.length >= STREAK_MIN_QUESTIONS;
  if (countsForStreak) {
    const rank = Number((await c.query<{ n: string }>("SELECT COALESCE(sum(ranking_points), 0) n FROM xp_events WHERE profile_id = $1 AND local_date = $2", [s.profile_id, today])).rows[0]!.n);
    const ins = await c.query("INSERT INTO xp_events(profile_id, event_type, source_id, points, ranking_points, local_date) VALUES ($1, 'mission', $2, $3, $4, $5) ON CONFLICT DO NOTHING",
      [s.profile_id, s.id, XP.MISSION, rankingXpAllowance(rank, XP.MISSION), today]);
    await c.query(
      `INSERT INTO daily_activity(profile_id, local_date, completed_missions, streak_credit, xp) VALUES ($1, $2, 1, true, $3)
       ON CONFLICT (profile_id, local_date) DO UPDATE SET completed_missions = daily_activity.completed_missions + 1, streak_credit = true, xp = daily_activity.xp + $3`,
      [s.profile_id, today, ins.rowCount ? XP.MISSION : 0]);
  }
  const xp = Number((await c.query<{ n: string }>(
    `SELECT COALESCE(sum(points), 0) n FROM xp_events WHERE profile_id = $1 AND (source_id = $2::text OR source_id IN (SELECT id::text FROM session_items WHERE session_id = $2::uuid))`, [s.profile_id, s.id])).rows[0]!.n);
  const streak = await streakFor(c, s.profile_id, today);
  const badges = await awardBadges(c, s.profile_id, s.id);
  const enabled = new Set(enabledSkillIds(await loadSettings(c, s.profile_id)));
  const weakest = (await c.query<{ skill_id: string }>(
    "SELECT skill_id FROM skill_state WHERE profile_id = $1 AND status IN ('remediation','learning','calibrating') ORDER BY (status = 'remediation') DESC, mastery_cached ASC LIMIT 10", [s.profile_id])).rows.find((r) => enabled.has(r.skill_id));
  const nextGoal = weakest ? `Próximo objetivo: ${SKILL_BY_ID.get(weakest.skill_id)?.name ?? weakest.skill_id}` : "Próximo objetivo: vuelve mañana para mantener la racha";
  const summary: Summary = {
    accuracyIndependent: indep.length ? Math.round((indep.filter((a) => a.is_correct).length / indep.length) * 100) / 100 : null,
    answered: first.length, correctedConcepts: [...corrected], xp, badges, nextGoal,
    streak: { current: streak.current, best: streak.best, freezesAvailable: streak.freezesAvailable }, countsForStreak,
  };
  await c.query("UPDATE sessions SET state = 'completed', completed_at = now(), config_json = config_json || jsonb_build_object('summary', $2::jsonb) WHERE id = $1", [s.id, JSON.stringify(summary)]);
  if (s.mode === "diagnostic") {
    // Recalibrate starting levels from the diagnostic: right → at least the probed level; wrong → one below it.
    const probes = (await c.query<{ skill: string; level: number; is_correct: boolean }>(
      `SELECT e.primary_skill_id skill, e.difficulty level, a.is_correct FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id
       WHERE si.session_id = $1 AND a.attempt_no = 1`, [s.id])).rows;
    for (const p of probes) {
      const lvl = p.is_correct ? p.level : Math.max(1, p.level - 1);
      await c.query(
        `INSERT INTO skill_state(profile_id, skill_id, active_level, status) VALUES ($1, $2, $3, 'calibrating')
         ON CONFLICT (profile_id, skill_id) DO UPDATE SET active_level = CASE WHEN $4 THEN GREATEST(skill_state.active_level, $3) ELSE LEAST(skill_state.active_level, $3) END, updated_at = now()`,
        [s.profile_id, p.skill, lvl, p.is_correct]);
    }
  }
  if (s.mode === "diagnostic" && s.config_json.diagnosticBlock === 1) {
    await c.query("INSERT INTO diagnostic_baselines(profile_id, session_id) VALUES ($1, $2)", [s.profile_id, s.id]);
  }
  return summary;
}
