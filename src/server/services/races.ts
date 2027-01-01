import "server-only";
import type { PoolClient } from "pg";
import type { Queryable } from "../db";
import type { Actor } from "../auth";
import { BadRequest, Conflict, Forbidden, NotFound } from "../http";
import { DAILY_TOQUES, MAX_OPEN_RACES, RACE_HOURS, PENDING_HOURS, raceBadges, raceOutcome } from "@/engine/races";
import { rankingXpAllowance } from "@/engine/xp";
import { localDate } from "@/engine/time";
import { BADGES } from "@/engine/badges";

type Student = Actor & { profileId: string };
type RaceRow = {
  id: string; challenger_id: string; opponent_id: string; state: string; created_at: Date; accepted_at: Date | null; ends_at: Date | null;
  resolved_at: Date | null; challenger_xp: number | null; opponent_xp: number | null; winner_id: string | null;
};

/** Ranking XP a profile earned in [from, to), race bonuses excluded (a race never feeds another). */
async function xpBetween(c: Queryable, profileId: string, from: Date, to: Date): Promise<number> {
  const r = await c.query<{ n: string }>(
    "SELECT COALESCE(sum(ranking_points), 0) n FROM xp_events WHERE profile_id = $1 AND event_type <> 'race' AND created_at >= $2 AND created_at < $3", [profileId, from, to]);
  return Number(r.rows[0]!.n);
}

/** Race bonus, dated on the (local) day the race ended: settling late must not move it into another week or day cap. */
async function award(c: Queryable, profileId: string, raceId: string, points: number, endedAt: Date) {
  if (points <= 0) return;
  const tz = (await c.query<{ timezone: string }>("SELECT timezone FROM profiles WHERE id = $1", [profileId])).rows[0]!.timezone;
  const day = localDate(endedAt.toISOString(), tz);
  const rank = Number((await c.query<{ n: string }>("SELECT COALESCE(sum(ranking_points), 0) n FROM xp_events WHERE profile_id = $1 AND local_date = $2", [profileId, day])).rows[0]!.n);
  const ins = await c.query(
    "INSERT INTO xp_events(profile_id, event_type, source_id, points, ranking_points, local_date) VALUES ($1, 'race', $2, $3, $4, $5) ON CONFLICT DO NOTHING",
    [profileId, raceId, points, rankingXpAllowance(rank, points), day]);
  if (ins.rowCount) await c.query(
    "INSERT INTO daily_activity(profile_id, local_date, xp) VALUES ($1,$2,$3) ON CONFLICT (profile_id, local_date) DO UPDATE SET xp = daily_activity.xp + $3", [profileId, day, points]);
}

async function awardRaceBadges(c: Queryable, profileId: string, raceId: string) {
  const s = await stats(c, profileId);
  for (const code of raceBadges(s)) await c.query("INSERT INTO badges(profile_id, badge_code, source_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [profileId, code, raceId]);
}

async function stats(c: Queryable, profileId: string) {
  const r = await c.query<{ wins: number; finished: number }>(
    "SELECT count(*) FILTER (WHERE winner_id = $1)::int wins, count(*)::int finished FROM races WHERE state = 'finished' AND (challenger_id = $1 OR opponent_id = $1)", [profileId]);
  return r.rows[0]!;
}

/**
 * Close every race of the group that is due. Idempotent.
 * - Open races stop as soon as they are no longer allowed: the ranking was switched off, a student stopped sharing, or one left the group.
 *   No scores stay visible to anyone and no bonus is paid.
 * - Lapsed toques expire.
 * - Finished races get their scores, bonus and badges.
 */
export async function settleRaces(c: PoolClient, familyId: string): Promise<void> {
  await c.query(
    `UPDATE races r SET state = 'cancelled', resolved_at = now() FROM families f
     WHERE r.family_id = $1 AND f.id = r.family_id AND r.state IN ('pending','active') AND (
       NOT f.ranking_enabled
       OR EXISTS (SELECT 1 FROM profiles p LEFT JOIN profile_settings ps ON ps.profile_id = p.id
                  WHERE p.id IN (r.challenger_id, r.opponent_id) AND (p.family_id <> r.family_id OR NOT COALESCE(ps.sharing_opt_in, false))))`, [familyId]);
  await c.query(`UPDATE races SET state = 'expired', resolved_at = now() WHERE family_id = $1 AND state = 'pending' AND created_at <= now() - make_interval(hours => $2)`, [familyId, PENDING_HOURS]);
  const due = await c.query<RaceRow>("SELECT * FROM races WHERE family_id = $1 AND state = 'active' AND ends_at <= now() FOR UPDATE SKIP LOCKED", [familyId]);
  for (const r of due.rows) {
    const a = { id: r.challenger_id, xp: await xpBetween(c, r.challenger_id, r.accepted_at!, r.ends_at!) };
    const b = { id: r.opponent_id, xp: await xpBetween(c, r.opponent_id, r.accepted_at!, r.ends_at!) };
    const out = raceOutcome(a, b);
    await c.query("UPDATE races SET state = 'finished', resolved_at = now(), challenger_xp = $2, opponent_xp = $3, winner_id = $4 WHERE id = $1", [r.id, a.xp, b.xp, out.winnerId]);
    for (const p of [a.id, b.id]) { await award(c, p, r.id, out.bonus[p] ?? 0, r.ends_at!); await awardRaceBadges(c, p, r.id); }
  }
}

type Eligibility = { eligible: true } | { eligible: false; reason: "sandbox" | "ranking_off" | "sharing_off" };
async function eligibility(c: Queryable, a: Student): Promise<Eligibility> {
  if (a.sandbox) return { eligible: false, reason: "sandbox" };
  const r = (await c.query<{ ranking_enabled: boolean; sharing: boolean }>(
    "SELECT f.ranking_enabled, COALESCE(ps.sharing_opt_in, false) sharing FROM families f LEFT JOIN profile_settings ps ON ps.profile_id = $2 WHERE f.id = $1", [a.familyId, a.profileId])).rows[0]!;
  if (!r.ranking_enabled) return { eligible: false, reason: "ranking_off" };
  if (!r.sharing) return { eligible: false, reason: "sharing_off" };
  return { eligible: true };
}

/** Groupmates who can race: same group, not a practice profile, sharing their scores. */
async function mates(c: Queryable, a: Student) {
  return (await c.query<{ id: string; alias: string; avatar_id: string }>(
    `SELECT p.id, p.alias, p.avatar_id FROM profiles p JOIN profile_settings ps ON ps.profile_id = p.id
     WHERE p.family_id = $1 AND NOT p.sandbox AND ps.sharing_opt_in AND p.id <> $2 ORDER BY p.alias`, [a.familyId, a.profileId])).rows;
}

const toquesIn24h = async (c: Queryable, profileId: string) =>
  Number((await c.query<{ n: string }>("SELECT count(*) n FROM races WHERE challenger_id = $1 AND created_at > now() - interval '24 hours'", [profileId])).rows[0]!.n);
const openRaces = async (c: Queryable, profileId: string) =>
  Number((await c.query<{ n: string }>("SELECT count(*) n FROM races WHERE state IN ('pending','active') AND (challenger_id = $1 OR opponent_id = $1)", [profileId])).rows[0]!.n);

export async function racesView(c: PoolClient, a: Student) {
  await settleRaces(c, a.familyId);
  const el = await eligibility(c, a);
  const group = (await c.query<{ name: string }>("SELECT name FROM families WHERE id = $1", [a.familyId])).rows[0]!.name;
  const rows = (await c.query<RaceRow & { other_alias: string; other_avatar: string; other_id: string }>(
    `SELECT r.*, o.id other_id, o.alias other_alias, o.avatar_id other_avatar FROM races r
     JOIN profiles o ON o.id = CASE WHEN r.challenger_id = $1 THEN r.opponent_id ELSE r.challenger_id END
     WHERE (r.challenger_id = $1 OR r.opponent_id = $1) AND r.family_id = $2 AND (r.state IN ('pending','active') OR r.resolved_at > now() - interval '14 days')
     ORDER BY COALESCE(r.resolved_at, r.created_at) DESC`, [a.profileId, a.familyId])).rows;
  const opponent = (r: (typeof rows)[number]) => ({ profileId: r.other_id, alias: r.other_alias, avatarId: r.other_avatar });
  const mine = (r: RaceRow) => r.challenger_id === a.profileId;
  const active = [];
  for (const r of rows.filter((x) => x.state === "active")) {
    const now = new Date();
    active.push({
      id: r.id, opponent: opponent(r), endsAt: r.ends_at!.toISOString(),
      myXp: await xpBetween(c, a.profileId, r.accepted_at!, now), theirXp: await xpBetween(c, r.other_id, r.accepted_at!, now),
    });
  }
  const recent = rows.filter((x) => !["pending", "active"].includes(x.state)).slice(0, 8).map((r) => {
    const my = mine(r) ? r.challenger_xp : r.opponent_xp, their = mine(r) ? r.opponent_xp : r.challenger_xp;
    const result: "won" | "lost" | "draw" | null = r.state !== "finished" ? null : r.winner_id === null ? "draw" : r.winner_id === a.profileId ? "won" : "lost";
    return { id: r.id, state: r.state, opponent: opponent(r), givenByMe: mine(r), myXp: my, theirXp: their, result, resolvedAt: r.resolved_at?.toISOString() ?? null, fresh: !!r.resolved_at && Date.now() - r.resolved_at.getTime() < 86_400_000 };
  });
  const pending = rows.filter((x) => x.state === "pending");
  const expiresAt = (r: RaceRow) => new Date(r.created_at.getTime() + PENDING_HOURS * 3_600_000).toISOString();
  const busyWith = new Set(rows.filter((x) => x.state === "pending" || x.state === "active").map((x) => x.other_id));
  const s = await stats(c, a.profileId);
  const earned = (await c.query<{ badge_code: keyof typeof BADGES }>("SELECT badge_code FROM badges WHERE profile_id = $1 AND badge_code IN ('RACE_WIN','RACE_5')", [a.profileId])).rows;
  return {
    group, ...el, reason: el.eligible ? null : el.reason,
    mates: el.eligible ? (await mates(c, a)).map((m) => ({ profileId: m.id, alias: m.alias, avatarId: m.avatar_id, busy: busyWith.has(m.id) })) : [],
    incoming: pending.filter((r) => !mine(r)).map((r) => ({ id: r.id, opponent: opponent(r), expiresAt: expiresAt(r) })),
    outgoing: pending.filter(mine).map((r) => ({ id: r.id, opponent: opponent(r), expiresAt: expiresAt(r) })),
    active, recent,
    toquesLeft: Math.max(0, DAILY_TOQUES - (await toquesIn24h(c, a.profileId))),
    stats: s, badges: earned.map((b) => ({ code: b.badge_code, ...BADGES[b.badge_code] })),
  };
}

function refuse(reason: "sandbox" | "ranking_off" | "sharing_off"): never {
  if (reason === "sandbox") throw new Forbidden("La práctica del tutor no participa en carreras.");
  if (reason === "ranking_off") throw new Conflict("Las carreras están desactivadas en tu grupo.", "ranking_off");
  throw new Conflict("Activa «compartir mis puntuaciones» en tu perfil para hacer carreras.", "sharing_off");
}

export async function giveToque(c: PoolClient, a: Student, opponentId: string): Promise<{ id: string }> {
  if (opponentId === a.profileId) throw new BadRequest("No puedes echarte una carrera a ti.");
  const el = await eligibility(c, a);
  if (!el.eligible) refuse(el.reason);
  if (!/^[0-9a-f-]{36}$/i.test(opponentId)) throw new NotFound();
  // Lock both students (in id order, like every other writer) so the daily limit, the open-race cap and a concurrent move cannot be raced.
  await c.query("SELECT 1 FROM profiles WHERE id = ANY($1) ORDER BY id FOR UPDATE", [[a.profileId, opponentId]]);
  await settleRaces(c, a.familyId);
  if (!(await mates(c, a)).some((m) => m.id === opponentId)) throw new NotFound();
  if ((await toquesIn24h(c, a.profileId)) >= DAILY_TOQUES) throw new Conflict(`Ya has dado ${DAILY_TOQUES} toques hoy. Mañana puedes dar más.`, "toque_limit");
  for (const p of [a.profileId, opponentId]) {
    if ((await openRaces(c, p)) >= MAX_OPEN_RACES) throw new Conflict(p === a.profileId ? "Ya tienes 3 carreras abiertas. Termina alguna primero." : "Esa persona ya tiene 3 carreras abiertas. Prueba más tarde.", "too_many_races");
  }
  try {
    const r = await c.query<{ id: string }>("INSERT INTO races(family_id, challenger_id, opponent_id) VALUES ($1, $2, $3) RETURNING id", [a.familyId, a.profileId, opponentId]);
    return { id: r.rows[0]!.id };
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new Conflict("Ya tenéis una carrera pendiente o en marcha.", "race_exists");
    throw e;
  }
}

export async function answerToque(c: PoolClient, a: Student, raceId: string, action: "accept" | "decline" | "cancel"): Promise<{ state: string }> {
  if (a.sandbox) refuse("sandbox");
  if (!/^[0-9a-f-]{36}$/i.test(raceId)) throw new NotFound();
  await settleRaces(c, a.familyId);
  const r = (await c.query<RaceRow>("SELECT * FROM races WHERE id = $1 AND family_id = $2 FOR UPDATE", [raceId, a.familyId])).rows[0];
  const mineAsChallenger = r?.challenger_id === a.profileId, mineAsOpponent = r?.opponent_id === a.profileId;
  if (!r || (action === "cancel" ? !mineAsChallenger : !mineAsOpponent)) throw new NotFound();
  if (r.state !== "pending") throw new Conflict("Este toque ya no está pendiente.", "race_closed");
  if (action === "accept") {
    const el = await eligibility(c, a);
    if (!el.eligible) refuse(el.reason);
    if (!(await mates(c, a)).some((m) => m.id === r.challenger_id)) throw new Conflict("Esa persona ya no comparte sus puntuaciones.", "race_closed");
    await c.query(`UPDATE races SET state = 'active', accepted_at = now(), ends_at = now() + make_interval(hours => $2) WHERE id = $1`, [r.id, RACE_HOURS]);
    return { state: "active" };
  }
  const state = action === "decline" ? "declined" : "cancelled";
  await c.query("UPDATE races SET state = $2, resolved_at = now() WHERE id = $1", [r.id, state]);
  return { state };
}

/** A student leaving the group (moved by the admin) abandons every open race. */
export async function cancelOpenRaces(c: Queryable, profileId: string): Promise<void> {
  await c.query("UPDATE races SET state = 'cancelled', resolved_at = now() WHERE state IN ('pending','active') AND (challenger_id = $1 OR opponent_id = $1)", [profileId]);
}
