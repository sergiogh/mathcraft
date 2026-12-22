export type MissionMode = "short" | "normal" | "intensive";
export type SectionKind = "quick" | "warmup" | "workshop" | "application" | "sprint" | "review" | "exam_part";
export type MissionSection = { kind: SectionKind; count: number; timed: boolean; durationSec?: number };

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** §3.1 session structure, opening with a cálculo rápido warm-up. Sprint is offered only for skills already mastered enough. */
export function missionPlan(mode: MissionMode, minutes: number, sprintUnlocked: boolean): MissionSection[] {
  if (mode === "short") return [
    { kind: "quick", count: 2, timed: false },
    { kind: "warmup", count: 1, timed: false },
    { kind: "workshop", count: 2, timed: false },
    { kind: "review", count: 1, timed: false },
  ];
  const f = clamp(minutes, 10, 45) / 20;
  const plan: MissionSection[] = [
    // about 2 minutes of fast mental arithmetic first
    { kind: "quick", count: clamp(Math.round(6 * f), 4, 8), timed: false },
    { kind: "warmup", count: clamp(Math.round(6 * f), 5, 8), timed: false },
    { kind: "workshop", count: clamp(Math.round(6 * f), 5, 8), timed: false },
    { kind: "application", count: clamp(Math.round(1.5 * f), 1, 2), timed: false },
  ];
  if (sprintUnlocked) plan.push({ kind: "sprint", count: 0, timed: true, durationSec: 60 });
  plan.push({ kind: "review", count: clamp(Math.round(3 * f), 2, 4), timed: false });
  if (mode === "intensive") {
    plan.find((s) => s.kind === "application")!.count += 2;
    plan.push({ kind: "exam_part", count: 4, timed: false });
  }
  return plan;
}

/** Questions that count toward the streak's six-question minimum (sprints are counted separately). */
export const gradableCount = (plan: MissionSection[]) => plan.filter((s) => s.kind !== "sprint").reduce((n, s) => n + s.count, 0);

export const STREAK_MIN_QUESTIONS = 6;
