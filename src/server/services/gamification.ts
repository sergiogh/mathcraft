import "server-only";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import type { Queryable } from "../db";
import { Conflict, Forbidden, NotFound } from "../http";
import type { Actor } from "../auth";
import type { AnswerInput, Difficulty } from "@/engine/types";
import { grade } from "@/engine/grading";
import { sprintScore, xpForSprint, rankingXpAllowance } from "@/engine/xp";
import { sprintUnlocked } from "@/engine/speed";
import { rankSprint, rankXp, WEEKLY_CHALLENGES } from "@/engine/leaderboard";
import { localDate, weekStart, addDays } from "@/engine/time";
import { CHALLENGES, CHALLENGE_BY_ID, type ChallengeDef } from "@/curriculum/challenges";
import { getFamily } from "@/engine/registry";
import { itemForUpdate, topUp, view, type QueueEntry, type SessionRow } from "./sessions";
import type { AttemptBody } from "./attempts";
import { GRADING_VERSION } from "./attempts";
import { awardBadges } from "./progress-shared";

export const GRACE_MS = 2000;
const QUEUE_LEN = 240;

const skillsOf = (ch: ChallengeDef) => [...new Set(ch.scope.map((s) => getFamily(s.familyId)!.skillIds[0]!))];

/** Eligibility per §: two sessions ≥ 90% (≥ 3 answers) and ≥ 10 attempts on the challenge's skills. */
export async function eligibility(c: Queryable, profileId: string, ch: ChallengeDef): Promise<boolean> {
  const r = await c.query<{ session_id: string; n: number; ok: number }>(
    `SELECT si.session_id, count(*)::int n, count(*) FILTER (WHERE a.is_correct)::int ok
     FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id JOIN sessions s ON s.id = si.session_id
     WHERE a.profile_id = $1 AND a.attempt_no = 1 AND s.mode <> 'sprint' AND e.primary_skill_id = ANY($2) GROUP BY si.session_id`, [profileId, skillsOf(ch)]);
  const total = r.rows.reduce((s, x) => s + x.n, 0);
  return sprintUnlocked(r.rows.map((x) => ({ sessionId: x.session_id, acc: x.ok / x.n, n: x.n })), total);
}

export async function createSprint(c: PoolClient, actor: Actor & { profileId: string }, challengeId: string, duration: number): Promise<SessionRow> {
  const ch = CHALLENGE_BY_ID.get(challengeId);
  if (!ch || !ch.durations.includes(duration)) throw new NotFound("Reto desconocido.");
  const open = await c.query<SessionRow>("SELECT *, local_date::text FROM sessions WHERE profile_id = $1 AND mode = 'sprint' AND state IN ('new','in_progress') FOR UPDATE", [actor.profileId]);
  for (const s of open.rows) {
    if (s.deadline_at && s.deadline_at.getTime() + GRACE_MS < Date.now()) await finishSprint(c, s);
    else throw new Conflict("Ya hay un sprint en marcha.", "sprint_open");
  }
  if (!(await eligibility(c, actor.profileId, ch))) throw new Conflict("Practica un poco más esta habilidad para desbloquear su sprint.", "sprint_locked");
  const seed = randomBytes(8).toString("hex");
  const queue: QueueEntry[] = Array.from({ length: QUEUE_LEN }, (_, i) => {
    const sc = ch.scope[(i + seed.charCodeAt(i % seed.length)) % ch.scope.length]!;
    return { kind: "sprint", skillId: getFamily(sc.familyId)!.skillIds[0]!, familyId: sc.familyId, level: sc.level as Difficulty, variant: sc.variant };
  });
  const today = localDate(new Date().toISOString(), actor.tz);
  try {
    const r = await c.query<SessionRow>(
      `INSERT INTO sessions(profile_id, mode, state, local_date, timezone_snapshot, target_count, config_json, started_at, deadline_at, challenge_id, challenge_version)
       VALUES ($1, 'sprint', 'in_progress', $2, $3, 0, $4, now(), now() + make_interval(secs => $5), $6, $7) RETURNING *, local_date::text`,
      [actor.profileId, today, actor.tz, { queue, duration }, duration, ch.id, ch.version]);
    await topUp(c, r.rows[0]!);
    return r.rows[0]!;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new Conflict("Ya hay un sprint en marcha.", "sprint_open");
    throw e;
  }
}

async function counts(c: Queryable, sessionId: string) {
  const r = await c.query<{ correct: number; wrong: number }>(
    `SELECT count(*) FILTER (WHERE a.is_correct)::int correct, count(*) FILTER (WHERE NOT a.is_correct)::int wrong
     FROM attempts a JOIN session_items si ON si.id = a.session_item_id WHERE si.session_id = $1`, [sessionId]);
  return r.rows[0]!;
}

/** Sprint answers: fast feedback, no hints, no per-answer XP or mastery updates; late answers are refused. */
export async function sprintAttempt(c: PoolClient, s: SessionRow, b: AttemptBody) {
  const prior = await c.query("SELECT result_json FROM attempts WHERE profile_id = $1 AND idempotency_key = $2", [s.profile_id, b.idempotencyKey]);
  if (prior.rows[0]) return prior.rows[0].result_json;
  if (s.state !== "in_progress" || (s.deadline_at && Date.now() > s.deadline_at.getTime() + GRACE_MS)) return { accepted: false, reason: "expired" as const };
  const it = await itemForUpdate(c, s, b.itemId);
  if (it.state !== "pending") return { accepted: false, reason: "already_answered" as const };
  const g = grade(it.private_json.answer, b.answer as AnswerInput, it.private_json.errorSignatures);
  if (g.invalid) return { accepted: false, reason: "invalid" as const };
  await c.query("UPDATE session_items SET state = $2 WHERE id = $1", [it.id, g.correct ? "correct" : "wrong"]);
  await topUp(c, s);
  const v = await view(c, s.id, s.profile_id);
  const result = { accepted: true, correct: g.correct, score: await counts(c, s.id), nextItem: v.item };
  result.score = { correct: result.score.correct + (g.correct ? 1 : 0), wrong: result.score.wrong + (g.correct ? 0 : 1) };
  await c.query(
    `INSERT INTO attempts(profile_id, session_item_id, attempt_no, idempotency_key, input_json, is_correct, partial_points, independent, error_tags, active_ms, grading_version, result_json)
     VALUES ($1,$2,1,$3,$4,$5,$6,false,$7,$8,$9,$10)`,
    [s.profile_id, it.id, b.idempotencyKey, b.answer, g.correct, String(g.score), g.matchedTags, b.activeMs, GRADING_VERSION, result]);
  return result;
}

export type SprintSummary = { correct: number; wrong: number; score: number; accuracy: number | null; validRecord: boolean; newRecord: boolean; xp: number; previousBest: number | null; badges: unknown[] };

const EARLY_FINISH_GRACE_MS = 5_000;

export async function finishSprint(c: Queryable, s: SessionRow): Promise<SprintSummary> {
  if (s.state === "completed" && s.config_json.summary) return s.config_json.summary as SprintSummary;
  const { correct, wrong } = await counts(c, s.id);
  const raw = sprintScore(correct, wrong);
  // AC-08: no record from abandonment. A sprint closed well before its deadline (Exit, or auto-closed by a new sprint) is not rankable.
  const abandoned = !!s.deadline_at && Date.now() < s.deadline_at.getTime() - EARLY_FINISH_GRACE_MS;
  const sc = abandoned ? { ...raw, validRecord: false } : raw;
  const duration = Number(s.config_json.duration);
  const prev = await c.query<{ score: number; correct_count: number; wrong_count: number; achieved_at: Date }>(
    "SELECT score, correct_count, wrong_count, achieved_at FROM personal_bests WHERE profile_id = $1 AND challenge_id = $2 AND challenge_version = $3 AND duration = $4 FOR UPDATE",
    [s.profile_id, s.challenge_id, s.challenge_version, duration]);
  const p = prev.rows[0];
  const better = !p || rankSprint([
    { alias: "new", correct, wrong, finishedAt: new Date().toISOString() },
    { alias: "old", correct: p.correct_count, wrong: p.wrong_count, finishedAt: p.achieved_at.toISOString() },
  ])[0]!.alias === "new";
  const newRecord = sc.validRecord && better;
  if (newRecord) {
    await c.query(
      `INSERT INTO personal_bests(profile_id, challenge_id, challenge_version, duration, score, correct_count, wrong_count, session_id, achieved_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())
       ON CONFLICT (profile_id, challenge_id, challenge_version, duration) DO UPDATE SET score=$5, correct_count=$6, wrong_count=$7, session_id=$8, achieved_at=now()`,
      [s.profile_id, s.challenge_id, s.challenge_version, duration, sc.score, correct, wrong, s.id]);
  }
  const points = xpForSprint(sc.score);
  const rank = Number((await c.query<{ n: string }>("SELECT COALESCE(sum(ranking_points), 0) n FROM xp_events WHERE profile_id = $1 AND local_date = $2", [s.profile_id, s.local_date])).rows[0]!.n);
  const ins = points > 0 ? await c.query(
    "INSERT INTO xp_events(profile_id, event_type, source_id, points, ranking_points, local_date) VALUES ($1, 'sprint', $2, $3, $4, $5) ON CONFLICT DO NOTHING",
    [s.profile_id, s.id, points, rankingXpAllowance(rank, points), s.local_date]) : { rowCount: 0 };
  if (ins.rowCount) await c.query(
    "INSERT INTO daily_activity(profile_id, local_date, xp) VALUES ($1,$2,$3) ON CONFLICT (profile_id, local_date) DO UPDATE SET xp = daily_activity.xp + $3", [s.profile_id, s.local_date, points]);
  const resultJson = { correct, wrong, score: sc.score, accuracy: sc.accuracy, valid: sc.validRecord };
  await c.query("UPDATE sessions SET config_json = config_json || jsonb_build_object('result', $2::jsonb), state = 'completed', completed_at = now() WHERE id = $1", [s.id, JSON.stringify(resultJson)]);
  const badges = await awardBadges(c, s.profile_id, s.id);
  const summary: SprintSummary = { correct, wrong, score: sc.score, accuracy: sc.accuracy, validRecord: sc.validRecord, newRecord, xp: ins.rowCount ? points : 0, previousBest: p?.score ?? null, badges };
  await c.query("UPDATE sessions SET config_json = config_json || jsonb_build_object('summary', $2::jsonb) WHERE id = $1", [s.id, JSON.stringify(summary)]);
  return summary;
}

/** Monday (local) of the week containing date. */
const weekOf = (date: string) => weekStart(date);

export async function weeklyProgress(c: Queryable, profileId: string, tz: string) {
  const from = weekOf(localDate(new Date().toISOString(), tz));
  const to = addDays(from, 7);
  const q = async (sql: string) => Number((await c.query<{ n: string }>(sql, [profileId, from, to])).rows[0]!.n);
  const missions = await q("SELECT COALESCE(sum(completed_missions),0) n FROM daily_activity WHERE profile_id = $1 AND local_date >= $2 AND local_date < $3");
  const join = `FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id JOIN sessions s ON s.id = si.session_id
                WHERE a.profile_id = $1 AND s.local_date >= $2 AND s.local_date < $3 AND a.is_correct`;
  const decimals = await q(`SELECT count(*) n ${join} AND a.independent AND e.family_key LIKE 'DEC.%'`);
  const problems = await q(`SELECT count(*) n ${join} AND e.family_key LIKE 'APP.%' AND e.private_json->'answer'->>'kind' = 'steps'`);
  const sprints = await q("SELECT count(*) n FROM sessions WHERE profile_id = $1 AND mode = 'sprint' AND state = 'completed' AND local_date >= $2 AND local_date < $3 AND (config_json->'result'->>'valid')::boolean");
  const value: Record<string, number> = { MISSIONS_4: missions, DECIMALS_10: decimals, PROBLEMS_2: problems, SPRINT_1: sprints };
  return { weekStart: from, challenges: WEEKLY_CHALLENGES.map((w) => ({ ...w, progress: Math.min(value[w.code] ?? 0, w.target), done: (value[w.code] ?? 0) >= w.target })) };
}

export async function challengesView(c: Queryable, profileId: string, tz: string) {
  const bests = (await c.query<{ challenge_id: string; challenge_version: number; duration: number; score: number; correct_count: number; wrong_count: number; achieved_at: Date }>(
    "SELECT * FROM personal_bests WHERE profile_id = $1", [profileId])).rows;
  const list = [];
  for (const ch of CHALLENGES) {
    list.push({
      id: ch.id, version: ch.version, name: ch.name, durations: ch.durations, unlocked: await eligibility(c, profileId, ch),
      bests: ch.durations.map((d) => {
        const b = bests.find((x) => x.challenge_id === ch.id && x.challenge_version === ch.version && x.duration === d);
        return { duration: d, score: b?.score ?? null, correct: b?.correct_count ?? null, wrong: b?.wrong_count ?? null, achievedAt: b?.achieved_at.toISOString() ?? null };
      }),
    });
  }
  return { challenges: list, weekly: await weeklyProgress(c, profileId, tz) };
}

type SprintResultRow = { profile_id: string; alias: string; correct: number; wrong: number; completed_at: Date; local_date: string };

async function sprintRows(c: Queryable, profileIds: string[], ch: ChallengeDef, duration: number, from?: string, to?: string): Promise<SprintResultRow[]> {
  const r = await c.query<SprintResultRow>(
    `SELECT s.profile_id, p.alias, (s.config_json->'result'->>'correct')::int correct, (s.config_json->'result'->>'wrong')::int wrong, s.completed_at, s.local_date::text
     FROM sessions s JOIN profiles p ON p.id = s.profile_id
     WHERE s.profile_id = ANY($1) AND s.mode = 'sprint' AND s.state = 'completed' AND s.challenge_id = $2 AND s.challenge_version = $3
       AND (s.config_json->>'duration')::int = $4 AND (s.config_json->'result'->>'valid')::boolean
       AND ($5::date IS NULL OR s.local_date >= $5::date) AND ($6::date IS NULL OR s.local_date < $6::date)`,
    [profileIds, ch.id, ch.version, duration, from ?? null, to ?? null]);
  return r.rows;
}

function bestPerProfile(rows: SprintResultRow[]) {
  const ranked = rankSprint(rows.map((r) => ({ ...r, finishedAt: r.completed_at.toISOString() })));
  const seen = new Set<string>();
  return ranked.filter((r) => (seen.has(r.profile_id) ? false : (seen.add(r.profile_id), true)));
}

export type LeaderboardQuery = { scope: "self" | "family"; week?: string; challengeId?: string; duration?: number };

export async function leaderboard(c: Queryable, actor: Actor, q: LeaderboardQuery) {
  const ch = CHALLENGE_BY_ID.get(q.challengeId ?? "tables");
  if (!ch) throw new NotFound("Reto desconocido.");
  const duration = q.duration ?? 60;
  const [fam] = (await c.query<{ ranking_enabled: boolean; timezone: string }>("SELECT ranking_enabled, timezone FROM families WHERE id = $1", [actor.familyId])).rows;
  const tz = fam!.timezone;
  const week = weekOf(q.week ?? localDate(new Date().toISOString(), tz));
  if (q.scope === "self") {
    if (!actor.profileId) throw new Forbidden();
    const all = await sprintRows(c, [actor.profileId], ch, duration);
    const best = (rows: SprintResultRow[]) => { const b = bestPerProfile(rows)[0]; return b ? { score: b.score, correct: b.correct, wrong: b.wrong, at: b.finishedAt } : null; };
    const month = week.slice(0, 7);
    return {
      scope: "self", challengeId: ch.id, version: ch.version, duration, week,
      weekly: best(all.filter((r) => r.local_date >= week && r.local_date < addDays(week, 7))),
      monthly: best(all.filter((r) => r.local_date.startsWith(month))),
      allTime: best(all),
    };
  }
  const members = (await c.query<{ id: string; alias: string }>(
    "SELECT p.id, p.alias FROM profiles p JOIN profile_settings ps ON ps.profile_id = p.id WHERE p.family_id = $1 AND NOT p.sandbox AND ps.sharing_opt_in", [actor.familyId])).rows;
  const visible = fam!.ranking_enabled && members.length >= 2 && (actor.role === "guardian" || members.some((m) => m.id === actor.profileId));
  if (!visible) return { scope: "family", visible: false, reason: !fam!.ranking_enabled ? "disabled" : members.length < 2 ? "too_few" : "not_opted_in", week, rows: [], xp: [] };
  const ids = members.map((m) => m.id);
  const rows = bestPerProfile(await sprintRows(c, ids, ch, duration, week, addDays(week, 7)))
    .map((r, i) => ({ rank: i + 1, alias: r.alias, score: r.score, correct: r.correct, wrong: r.wrong, me: r.profile_id === actor.profileId }));
  const xpRows = (await c.query<{ id: string; alias: string; xp: string }>(
    `SELECT p.id, p.alias, COALESCE(sum(x.ranking_points), 0) xp FROM profiles p LEFT JOIN xp_events x ON x.profile_id = p.id AND x.local_date >= $2 AND x.local_date < $3
     WHERE p.id = ANY($1) GROUP BY p.id, p.alias`, [ids, week, addDays(week, 7)])).rows;
  const xp = rankXp(xpRows.map((r) => ({ alias: r.alias, xp: Number(r.xp), me: r.id === actor.profileId })));
  return { scope: "family", visible: true, challengeId: ch.id, version: ch.version, duration, week, rows, xp };
}
