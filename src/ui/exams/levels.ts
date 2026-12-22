import { BAND, criterionLevel } from "@/engine/rubric";

export const CRITERIA = ["A", "B", "C", "D"] as const;
export type StoredCriterion = { points: string; max: string };
export type CriterionView = { k: (typeof CRITERIA)[number]; points80: number; level: number; band: string } | { k: (typeof CRITERIA)[number]; points80: null; level: null; band: null };

/** Levels 0–8 per criterion, derived from stored points so results from before the school rubric show the same way. */
export function levelsOf(by: Record<string, StoredCriterion | undefined>): CriterionView[] {
  return CRITERIA.map((k) => {
    const c = by[k];
    const lv = c ? criterionLevel(c.points, c.max) : null;
    return lv ? { k, ...lv, band: BAND[lv.level]! } : { k, points80: null, level: null, band: null };
  });
}

/** "A 5 · B 8 · C 5 · D 1", skipping criteria without questions. */
export const levelsLine = (by: Record<string, StoredCriterion | undefined>) =>
  levelsOf(by).filter((c) => c.level !== null).map((c) => `${c.k} ${c.level}`).join(" · ");

export const fmt80 = (x: number) => String(x).replace(".", ",");
