import type { Difficulty } from "./types";
import { HINT_XP_COST } from "./hints";

export type XpType = "answer" | "recovery" | "guided" | "mission" | "sprint" | "exam" | "challenge";
export type XpAward = { type: XpType; points: number };

export const XP = { L12: 10, L34: 15, RECOVERY: 5, GUIDED: 2, MISSION: 20, EXAM: 30, SPRINT_PER_NET: 2, SPRINT_CAP: 50 } as const;
export const XP_DAILY_RANKING_CAP = 300;
export const XP_PER_LEVEL = 250;

/** §7 XP for one attempt. No speed or screen-time multipliers. */
export function xpForAttempt(a: { correct: boolean; independent: boolean; level: Difficulty; guided: boolean; recovery?: boolean; instanceGuidedAwarded?: boolean; paidHints?: number }): XpAward[] {
  if (!a.correct) return [];
  if (a.independent) {
    const paid = a.paidHints ?? 0;
    const out: XpAward[] = [{ type: "answer", points: Math.max(XP.GUIDED, (a.level >= 3 ? XP.L34 : XP.L12) - HINT_XP_COST * paid) }];
    if (a.recovery && paid === 0) out.push({ type: "recovery", points: XP.RECOVERY });
    return out;
  }
  if (a.guided && !a.instanceGuidedAwarded) return [{ type: "guided", points: XP.GUIDED }];
  return [];
}

export const xpForSprint = (net: number) => Math.min(XP.SPRINT_CAP, XP.SPRINT_PER_NET * Math.max(0, net));

/** How much of `add` counts toward the weekly ranking given what already counted today. */
export const rankingXpAllowance = (alreadyToday: number, add: number) => Math.max(0, Math.min(add, XP_DAILY_RANKING_CAP - alreadyToday));

export const levelFromXp = (xp: number) => 1 + Math.floor(Math.max(0, xp) / XP_PER_LEVEL);

/** Original rank names. They describe effort, not academic mastery. */
export const RANKS = [
  { minLevel: 1, name: "Grumete" },
  { minLevel: 5, name: "Navegante" },
  { minLevel: 10, name: "Cartógrafa" },
  { minLevel: 20, name: "Capitana" },
  { minLevel: 40, name: "Almirante de los Números" },
];
export const rankFor = (level: number) => [...RANKS].reverse().find((r) => level >= r.minLevel)!;

export const SPRINT_RECORD_MIN_ANSWERS = 5;
export const SPRINT_RECORD_MIN_ACCURACY = 0.8;

export function sprintScore(correct: number, wrong: number): { score: number; accuracy: number | null; validRecord: boolean } {
  const n = correct + wrong;
  const accuracy = n ? correct / n : null;
  return { score: Math.max(0, correct - wrong), accuracy, validRecord: n >= SPRINT_RECORD_MIN_ANSWERS && accuracy !== null && accuracy >= SPRINT_RECORD_MIN_ACCURACY };
}
