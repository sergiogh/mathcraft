import { Q } from "@/math/rational";

/** School rubric (PAI): each criterion is scored out of 80; the level is the tens digit, no rounding, and 77–80 count as 8. */
export function levelFrom80(points80: number): number {
  if (points80 >= 77) return 8;
  return Math.max(0, Math.min(7, Math.floor(points80 / 10)));
}

/** Rubric band names by level, as in the school's "Niveles de logro". */
export const BAND = ["Sin nivel", "Limitado", "Limitado", "Adecuado", "Adecuado", "Considerable", "Considerable", "Excelente", "Excelente"] as const;

/** 2: per-criterion levels 0–8 stored with the result. 1: grade out of 10 only (levels are derived from points). */
export const SCORING_VERSION = 2;

const parseQ = (s: string): Q => {
  const [n, d] = s.split("/");
  return Q.of(BigInt(n!), BigInt(d ?? "1"));
};

/** Points out of 80 (floored to one decimal) and level for a criterion stored as rational strings ("3/2"). Null when it had no questions. */
export function criterionLevel(points: string, max: string): { points80: number; level: number } | null {
  const m = parseQ(max);
  if (m.isZero()) return null;
  const points80 = Math.floor(parseQ(points).div(m).mul(Q.of(800)).toNumber() + 1e-9) / 10;
  return { points80, level: levelFrom80(points80) };
}
