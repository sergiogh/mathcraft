import "server-only";
import type { Queryable } from "../db";
import { computeStreak, freezeToApply, type Day } from "@/engine/streak";
import { evaluateBadges, BADGES, type BadgeCode } from "@/engine/badges";
import { medianSeconds, SPEED_MIN_SAMPLES } from "@/engine/speed";
import { loadEvidence } from "./model";
import type { Evidence } from "@/engine/adaptive";

export async function loadDays(c: Queryable, profileId: string): Promise<Day[]> {
  const r = await c.query("SELECT local_date::text d, completed_missions, freeze_used, streak_credit FROM daily_activity WHERE profile_id = $1 AND local_date > now() - interval '400 days'", [profileId]);
  return r.rows.map((x) => ({ localDate: x.d, completedMissions: x.completed_missions, freezeUsed: x.freeze_used, streakCredit: x.streak_credit }));
}

/** Apply an earned freeze to yesterday if it alone breaks the streak, then compute the streak. */
export async function streakFor(c: Queryable, profileId: string, today: string) {
  let days = await loadDays(c, profileId);
  const f = freezeToApply(days, today);
  if (f) {
    await c.query(
      `INSERT INTO daily_activity(profile_id, local_date, freeze_used) VALUES ($1, $2, true) ON CONFLICT (profile_id, local_date) DO UPDATE SET freeze_used = true`, [profileId, f]);
    days = await loadDays(c, profileId);
  }
  return computeStreak(days, today);
}

function speedups(ev: Evidence[]) {
  const byFam = new Map<string, Evidence[]>();
  for (const e of ev) if (e.independent) { const k = `${e.templateKey.split(":")[0]}|${e.level}`; byFam.set(k, [...(byFam.get(k) ?? []), e]); }
  const out = [];
  for (const [k, xs] of byFam) {
    if (xs.length < 2 * SPEED_MIN_SAMPLES) continue;
    const [fam, lvl] = k.split("|") as [string, string];
    const sorted = [...xs].sort((a, b) => (a.at < b.at ? -1 : 1));
    const half = Math.floor(sorted.length / 2);
    const early = sorted.slice(0, half), late = sorted.slice(half);
    const b = medianSeconds(early, fam, Number(lvl) as Evidence["level"]), a = medianSeconds(late, fam, Number(lvl) as Evidence["level"]);
    if (a === null || b === null) continue;
    out.push({ before: b, after: a, nBefore: early.filter((e) => e.correct).length, nAfter: late.filter((e) => e.correct).length, accAfter: late.filter((e) => e.correct).length / late.length });
  }
  return out;
}

/** Evaluate and persist badges; returns the newly earned ones. */
export async function awardBadges(c: Queryable, profileId: string, sourceId: string): Promise<{ code: BadgeCode; name: string; description: string }[]> {
  const ev = await loadEvidence(c, profileId);
  const frac: Record<string, number> = {};
  for (const e of ev) if (e.skillId.startsWith("FRA.") && e.correct && e.independent) frac[e.localDate] = (frac[e.localDate] ?? 0) + 1;
  const checked = Number((await c.query<{ n: string }>(
    `SELECT count(*) n FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id
     WHERE a.profile_id = $1 AND a.is_correct AND e.family_key LIKE 'APP.%'`, [profileId])).rows[0]!.n);
  const recovered = Number((await c.query<{ n: string }>("SELECT COALESCE(sum((state_json->>'recoverCount')::int), 0) n FROM skill_state WHERE profile_id = $1", [profileId])).rows[0]!.n);
  const sprints = (await c.query<{ correct: number; wrong: number }>(
    `SELECT COALESCE((config_json->'result'->>'correct')::int, 0) correct, COALESCE((config_json->'result'->>'wrong')::int, 0) wrong FROM sessions WHERE profile_id = $1 AND mode = 'sprint' AND state = 'completed'`, [profileId])).rows;
  const codes = evaluateBadges({ fractionCorrectByDate: frac, checkedProblems: checked, recoveredConcepts: recovered, sprints, speedups: speedups(ev) });
  const out = [];
  for (const code of codes) {
    const r = await c.query("INSERT INTO badges(profile_id, badge_code, source_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [profileId, code, sourceId]);
    if (r.rowCount) out.push({ code, ...BADGES[code] });
  }
  return out;
}
