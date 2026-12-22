/**
 * Graded hint ladder: the exercise's strategy hints, then its worked-solution steps with the result masked.
 * Rung 1 is free; each further rung costs XP; mastery credit is kept up to half the paid rungs.
 */
import { Q } from "@/math/rational";
import { formatQ } from "@/math/format";
import type { AnswerSpec } from "./types";

export type Rung = { kind: "hint" | "step"; label: string; text: string };
type LadderInput = { familyId: string; answer: AnswerSpec; hints: string[]; workedSolution: string[] };

export const HINT_XP_COST = 3;
const MASK = "?";
const RESULT = "Resultado: ";
const CHECK = "Comprobación:";
const WHY = " → ";

const CUSTOM_FAMILY = "CUSTOM";
const fmt = (v: Q) => formatQ(v, v.isFiniteDecimal() ? "decimal" : "fraction");

/**
 * The graded numeric values, or null when masking cannot hide the answer: choice, order, true/false, remainder,
 * factorization or expression answers (the answer lives in the wording), and guardian-written solutions (free text).
 */
export function maskableValues(ex: Pick<LadderInput, "familyId" | "answer">): string[] | null {
  if (ex.familyId === CUSTOM_FAMILY) return null;
  const specs = ex.answer.kind === "steps" ? ex.answer.parts.map((p) => p.spec) : [ex.answer];
  if (!specs.length || specs.some((s) => s.kind !== "number")) return null;
  return specs.map((s) => fmt(Q.fromJSON((s as Extract<AnswerSpec, { kind: "number" }>).value)));
}

/** The result, each "="-separated piece of it ("3⁴ = 81" → ["3⁴ = 81", "3⁴", "81"]), and every graded value. */
function resultPieces(lines: string[], values: string[]): string[] {
  const res = lines.find((l) => l.startsWith(RESULT))?.slice(RESULT.length).trim();
  return [...(res ? [res, ...res.split(" = ").map((x) => x.trim())] : []), ...values];
}

/** Replace the right-hand side of the last = or ≈ with "?" when it is a result piece, or always when `force`. */
function mask(line: string, pieces: string[], force: boolean): string {
  const at = line.indexOf(WHY);
  const calc = (at >= 0 ? line.slice(0, at) : line).trim();
  const why = at >= 0 ? line.slice(at) : "";
  if (pieces.includes(calc)) return MASK + why;
  const m = /^((?:.*\s)?[=≈])\s(.+)$/.exec(calc);
  if (m && (force || pieces.includes(m[2]!.trim()))) return `${m[1]} ${MASK}${why}`;
  return line;
}

export function hintLadder(ex: LadderInput): Rung[] {
  const values = maskableValues(ex);
  const pieces = resultPieces(ex.workedSolution, values ?? []);
  const steps = values ? ex.workedSolution.filter((l) => !l.startsWith(RESULT) && !l.startsWith(CHECK)) : [];
  return [
    ...ex.hints.map((text, i): Rung => ({ kind: "hint", label: i === 0 ? "Pista" : `Pista ${i + 1}`, text })),
    ...steps.map((l, i): Rung => ({ kind: "step", label: `Paso ${i + 1} de ${steps.length}`, text: mask(l, pieces, i === steps.length - 1) })),
  ];
}

/** Cost of having opened `opened` of `total` rungs. `independent` is the hint part of the mastery rule only. */
export function hintCost(opened: number, total: number): { paid: number; xpPenalty: number; independent: boolean } {
  const paid = Math.max(0, opened - 1);
  const paidTotal = Math.max(0, total - 1);
  return { paid, xpPenalty: HINT_XP_COST * paid, independent: 2 * paid <= paidTotal };
}

/** What opening the next rung would cost, or null when none is left. */
export function nextRungCost(opened: number, total: number): { xpCost: number; losesMastery: boolean } | null {
  if (opened >= total) return null;
  return { xpCost: opened === 0 ? 0 : HINT_XP_COST, losesMastery: hintCost(opened, total).independent && !hintCost(opened + 1, total).independent };
}
