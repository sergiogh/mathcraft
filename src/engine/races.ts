/** Toque: a one-to-one, 24 h point race between two students of the same group. Pure rules; the service persists them. */
export const RACE_HOURS = 24;
/** An unanswered toque lapses after this long. */
export const PENDING_HOURS = 24;
export const RACE_WIN_XP = 10;
export const RACE_DRAW_XP = 5;
/** Toques a student may give in any 24 h window. */
export const DAILY_TOQUES = 3;
/** Pending plus active races a student may be part of at once. */
export const MAX_OPEN_RACES = 3;

export type RaceState = "pending" | "active" | "declined" | "expired" | "finished" | "cancelled";

export function raceOutcome(a: { id: string; xp: number }, b: { id: string; xp: number }): { winnerId: string | null; bonus: Record<string, number> } {
  if (a.xp === b.xp) {
    const d = a.xp > 0 ? RACE_DRAW_XP : 0;
    return { winnerId: null, bonus: { [a.id]: d, [b.id]: d } };
  }
  const w = a.xp > b.xp ? a : b;
  return { winnerId: w.id, bonus: { [a.id]: w === a ? RACE_WIN_XP : 0, [b.id]: w === b ? RACE_WIN_XP : 0 } };
}

/** What a race turns into at `now`, or null if nothing is due. */
export function raceDue(r: { state: RaceState; createdAt: Date; endsAt: Date | null }, now: Date): "expired" | "finished" | null {
  if (r.state === "pending" && now.getTime() >= r.createdAt.getTime() + PENDING_HOURS * 3_600_000) return "expired";
  if (r.state === "active" && r.endsAt && now.getTime() >= r.endsAt.getTime()) return "finished";
  return null;
}

export function raceBadges(s: { wins: number; finished: number }): ("RACE_WIN" | "RACE_5")[] {
  const out: ("RACE_WIN" | "RACE_5")[] = [];
  if (s.wins >= 1) out.push("RACE_WIN");
  if (s.finished >= 5) out.push("RACE_5");
  return out;
}
