import { addDays, daysBetween, weekStart } from "./time";

/** streakCredit: a real mission (6+ answers) or a finished practice exam on that civil day. */
export type Day = { localDate: string; completedMissions: number; freezeUsed: boolean; streakCredit?: boolean };

const studied = (d: Day | undefined) => !!d && (d.completedMissions > 0 || !!d.streakCredit);
const covered = (d: Day | undefined) => studied(d) || (!!d && d.freezeUsed);

export const FREEZE_STUDY_DAYS = 4;

function freezes(days: Day[]): number {
  const perWeek = new Map<string, number>();
  for (const d of days) if (studied(d)) perWeek.set(weekStart(d.localDate), (perWeek.get(weekStart(d.localDate)) ?? 0) + 1);
  const earned = [...perWeek.values()].filter((n) => n >= FREEZE_STUDY_DAYS).length;
  const used = days.filter((d) => d.freezeUsed).length;
  return Math.max(0, Math.min(1, earned - used));
}

/** Streak by civil day: a day counts with a completed mission, or a freeze (shown, but not as a mission). */
export function computeStreak(days: Day[], today: string): { current: number; best: number; freezesAvailable: number; consistency30: number } {
  const map = new Map(days.map((d) => [d.localDate, d]));
  let start = covered(map.get(today)) ? today : addDays(today, -1);
  let current = 0;
  while (covered(map.get(start))) { current++; start = addDays(start, -1); }
  const sorted = [...days].filter(covered).map((d) => d.localDate).sort();
  let best = 0, run = 0, prev: string | null = null;
  for (const date of sorted) {
    run = prev && daysBetween(prev, date) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = date;
  }
  const from = addDays(today, -29);
  const studiedLast30 = days.filter((d) => studied(d) && d.localDate >= from && d.localDate <= today).length;
  return { current, best: Math.max(best, current), freezesAvailable: freezes(days), consistency30: studiedLast30 / 30 };
}

/** If exactly yesterday is missing and a freeze is available, return the date to cover. */
export function freezeToApply(days: Day[], today: string): string | null {
  const map = new Map(days.map((d) => [d.localDate, d]));
  const y = addDays(today, -1);
  if (covered(map.get(y)) || !covered(map.get(addDays(today, -2)))) return null;
  return freezes(days) > 0 ? y : null;
}
