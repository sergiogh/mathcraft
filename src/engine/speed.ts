import type { Difficulty } from "./types";
import type { Evidence } from "./adaptive";

export const SPEED_MIN_SAMPLES = 10;
const familyOf = (e: Evidence) => e.templateKey.split(":")[0]!;

/** Median seconds over independent correct answers of a family and level; null with < 10 samples. */
export function medianSeconds(ev: Evidence[], familyId: string, level: Difficulty): number | null {
  const xs = ev.filter((e) => e.correct && e.independent && e.level === level && familyOf(e) === familyId).map((e) => e.activeMs / 1000).sort((a, b) => a - b);
  if (xs.length < SPEED_MIN_SAMPLES) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid]! : (xs[mid - 1]! + xs[mid]!) / 2;
}

/** Independent correct answers per minute of active time. */
export function correctPerMinute(ev: Evidence[]): number | null {
  const ms = ev.reduce((s, e) => s + e.activeMs, 0);
  if (!ms) return null;
  return Math.round((ev.filter((e) => e.correct && e.independent).length / (ms / 60000)) * 10) / 10;
}

/** Sprint unlocked with ≥ 90% accuracy in two sessions and ≥ 10 attempts at the skill. */
export function sprintUnlocked(sessions: { sessionId: string; acc: number; n: number }[], attempts: number): boolean {
  return sessions.filter((s) => s.acc >= 0.9 && s.n >= 3).length >= 2 && attempts >= SPEED_MIN_SAMPLES;
}

/** Fast mental arithmetic: over the last 20 independent answers of a skill, ≥ 10 of them, ≥ 90% right and median time within target. */
export function isFast(ev: Evidence[], skillId: string, targetSec: number): boolean {
  const xs = ev.filter((e) => e.independent && e.skillId === skillId).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20);
  if (xs.length < SPEED_MIN_SAMPLES) return false;
  if (xs.filter((e) => e.correct).length / xs.length < 0.9) return false;
  const t = xs.filter((e) => e.correct).map((e) => e.activeMs / 1000).sort((a, b) => a - b);
  const mid = Math.floor(t.length / 2);
  const median = t.length % 2 ? t[mid]! : (t[mid - 1]! + t[mid]!) / 2;
  return median <= targetSec;
}
