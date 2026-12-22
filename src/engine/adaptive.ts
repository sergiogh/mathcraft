import type { Difficulty, ErrorTag } from "./types";
import { CONCEPTUAL_TAGS } from "./types";
import { addDays, startOfLocalDayUTC } from "./time";

export type Evidence = {
  skillId: string;
  level: Difficulty;
  correct: boolean;
  /** First submission, no hint/solution before, not a recent exact repeat, valid question. */
  independent: boolean;
  localDate: string;
  templateKey: string;
  tags: ErrorTag[];
  activeMs: number;
  at: string;
};

export type SkillStatus = "new" | "calibrating" | "learning" | "mastered" | "review_due" | "remediation";

export type SkillState = {
  skillId: string;
  activeLevel: Difficulty;
  status: SkillStatus;
  /** 0 = not scheduled / reset, 1..5 = index into INTERVALS. */
  intervalStage: number;
  dueAt: string | null;
  lastAdvanceDate: string | null;
  downshiftedFrom?: Difficulty;
  recoverCount: number;
};

export const INTERVALS = [1, 3, 7, 14, 30];
export const EVIDENCE_WINDOW_DAYS = 60;
export const EVIDENCE_KEEP = 12;
export const CALIBRATION_MIN = 5;

export const initialSkillState = (skillId: string, level: Difficulty = 1): SkillState => ({
  skillId, activeLevel: level, status: "new", intervalStage: 0, dueAt: null, lastAdvanceDate: null, recoverCount: 0,
});

const byRecent = (a: Evidence, b: Evidence) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);
const withinWindow = (e: Evidence, nowISO: string) => Date.parse(nowISO) - Date.parse(e.at) <= EVIDENCE_WINDOW_DAYS * 86_400_000;

/** Last 12 independent attempts for a skill at a level within the 60-day window, most recent first. */
export function recentIndependent(ev: Evidence[], skillId: string, level: Difficulty, nowISO: string): Evidence[] {
  return ev.filter((e) => e.skillId === skillId && e.level === level && e.independent && withinWindow(e, nowISO)).sort(byRecent).slice(0, EVIDENCE_KEEP);
}

export function masteryScore(ev: Evidence[]): { score: number; calibrating: boolean } {
  const c = ev.filter((e) => e.correct).length;
  return { score: Math.round((100 * (2 + c)) / (4 + ev.length)), calibrating: ev.length < CALIBRATION_MIN };
}

/** Two equal conceptual tags among the last five attempts of a skill. */
export function repeatedConceptualTag(ev: Evidence[], skillId: string): ErrorTag | null {
  const last5 = ev.filter((e) => e.skillId === skillId).sort(byRecent).slice(0, 5);
  const counts = new Map<ErrorTag, number>();
  for (const e of last5) for (const t of new Set(e.tags)) if (CONCEPTUAL_TAGS.includes(t)) counts.set(t, (counts.get(t) ?? 0) + 1);
  for (const [t, n] of counts) if (n >= 2) return t;
  return null;
}

function meetsLevelUp(levelEv: Evidence[]): boolean {
  const last10 = levelEv.slice(0, 10);
  return (
    last10.length >= 10 &&
    last10.filter((e) => e.correct).length >= 9 &&
    new Set(last10.map((e) => e.localDate)).size >= 2 &&
    new Set(last10.map((e) => e.templateKey)).size >= 2
  );
}

/** Apply the §6.2 rules after a new piece of evidence. `ev` must include `latest`. */
export function updateSkillState(s: SkillState, ev: Evidence[], latest: Evidence, now: { iso: string; localDate: string }): SkillState {
  const out: SkillState = { ...s };
  const skillEv = ev.filter((e) => e.skillId === s.skillId);
  const independentCount = skillEv.filter((e) => e.independent && withinWindow(e, now.iso)).length;
  if (out.status === "new" || out.status === "calibrating") out.status = independentCount < CALIBRATION_MIN ? "calibrating" : "learning";
  if (out.status === "review_due") out.status = "learning";

  if (latest.independent) {
    const levelEv = recentIndependent(ev, s.skillId, out.activeLevel, now.iso);
    const last5 = levelEv.slice(0, 5);
    if (out.downshiftedFrom && last5.length >= 5 && last5.filter((e) => e.correct).length >= 4) {
      out.activeLevel = out.downshiftedFrom;
      delete out.downshiftedFrom;
      if (out.status === "remediation") { out.status = "learning"; out.recoverCount++; }
    } else if (last5.length >= 5 && last5.filter((e) => e.correct).length <= 2 && out.activeLevel > 1) {
      out.downshiftedFrom = out.downshiftedFrom ?? out.activeLevel;
      out.activeLevel = (out.activeLevel - 1) as Difficulty;
      out.status = "remediation";
    } else if (meetsLevelUp(levelEv)) {
      if (out.activeLevel >= 3) out.status = "mastered";
      else { out.activeLevel = (out.activeLevel + 1) as Difficulty; if (out.status !== "remediation") out.status = "learning"; }
    }
  }

  const tag = repeatedConceptualTag(ev, s.skillId);
  if (tag) out.status = "remediation";
  else if (out.status === "remediation" && !out.downshiftedFrom) {
    const last3 = skillEv.filter((e) => e.independent).sort(byRecent).slice(0, 3);
    if (last3.length === 3 && last3.every((e) => e.correct)) { out.status = "learning"; out.recoverCount++; }
  }
  if (out.status !== "mastered" && out.status !== "remediation" && independentCount < CALIBRATION_MIN) out.status = "calibrating";
  return out;
}

/** §6.3 spacing. Due times are local midnights in UTC. */
export function nextReview(s: SkillState, latest: Evidence, now: { iso: string; localDate: string; tz: string }): { intervalStage: number; dueAt: string; sameSessionRetryAfter?: number; lastAdvanceDate: string | null } {
  if (!latest.correct || !latest.independent) {
    return { intervalStage: 0, dueAt: startOfLocalDayUTC(addDays(now.localDate, 1), now.tz), sameSessionRetryAfter: 3, lastAdvanceDate: s.lastAdvanceDate };
  }
  if (s.lastAdvanceDate === now.localDate && s.dueAt) return { intervalStage: s.intervalStage, dueAt: s.dueAt, lastAdvanceDate: s.lastAdvanceDate };
  const stage = Math.min(s.intervalStage + 1, INTERVALS.length);
  return { intervalStage: stage, dueAt: startOfLocalDayUTC(addDays(now.localDate, INTERVALS[stage - 1]!), now.tz), lastAdvanceDate: now.localDate };
}

/** Status for display: stale evidence means "review pending", never erased progress. */
export function effectiveStatus(s: SkillState, ev: Evidence[], nowISO: string): SkillStatus {
  const recent = ev.some((e) => e.skillId === s.skillId && e.independent && withinWindow(e, nowISO));
  if (!recent && (s.status === "mastered" || s.status === "learning")) return "review_due";
  return s.status;
}

/** Average mastery over calibrated skills, with coverage = share of enabled skills calibrated. */
export function globalMastery(states: SkillState[], ev: Evidence[], enabledSkillIds: string[], nowISO: string): { index: number | null; coverage: number; calibrated: number } {
  const scores: number[] = [];
  for (const s of states) {
    if (!enabledSkillIds.includes(s.skillId)) continue;
    const m = masteryScore(recentIndependent(ev, s.skillId, s.activeLevel, nowISO));
    if (!m.calibrating) scores.push(m.score);
  }
  return {
    index: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    coverage: enabledSkillIds.length ? scores.length / enabledSkillIds.length : 0,
    calibrated: scores.length,
  };
}
