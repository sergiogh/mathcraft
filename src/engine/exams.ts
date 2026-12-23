import { Q } from "@/math/rational";
import type { GradeResult } from "./grading";
import type { Difficulty } from "./types";
import type { UnitId } from "@/curriculum/units";
import { getFamily } from "./registry";

export type Criterion = "A" | "B" | "C" | "D";
export type SlotDef = { id: string; criterion: Criterion; familyId: string; level: Difficulty; variant?: string; points: string };
export type Slot = Omit<SlotDef, "points"> & { points: Q; seed: string };
export type BlueprintId = "diagnostic15" | "unit_NAT" | "unit_INT" | "unit_DIV" | "unit_POW" | "unit_FRA" | "unit_DEC" | "term45" | "intensive45";
export type Blueprint = { id: BlueprintId; name: string; minutes: number; slots: (Omit<SlotDef, "points"> & { points: Q })[] };

const s = (id: string, criterion: Criterion, familyId: string, level: Difficulty, points: string, variant?: string): SlotDef => ({ id, criterion, familyId, level, points, variant });

/** Mirrors the school's summative (sumativa trimestral MYP2, temas 1–4) and the pupil's weak spots; §8.1 weights and 40/45/15 difficulty. */
const TERM: SlotDef[] = [
  s("A1a", "A", "DIV.factor", 1, "0.4"), s("A1b", "A", "DIV.gcd2", 1, "0.3"), s("A1c", "A", "DIV.lcm2", 1, "0.3"),
  s("A2a", "A", "INT.sub", 1, "0.5"), s("A2b", "A", "POW.sign", 2, "0.5", "compare"),
  s("A3a", "A", "POW.samebase", 2, "0.5", "negbase"), s("A3b", "A", "POW.nested", 3, "0.5"),
  s("A4a", "A", "FRA.add", 1, "0.5"), s("A4b", "A", "FRA.div", 1, "0.5"),
  s("A5a", "A", "FRA.reduce", 1, "0.5", "twopart"), s("A5b", "A", "FRA.compare", 1, "0.5", "ascending"),
  s("B", "B", "PAT.alt", 2, "1.5", "alternating"),
  s("C1", "C", "COM.error", 3, "0.5", "marc"), s("C2", "C", "INT.line", 3, "0.5", "place"), s("C3", "C", "POW.repr", 1, "0.5", "table"),
  s("D", "D", "APP.tripfull", 2, "2", "standard"),
];

const DEFS: { id: BlueprintId; name: string; minutes: number; slots: SlotDef[] }[] = [
  { id: "diagnostic15", name: "Diagnóstico rápido", minutes: 15, slots: [
    s("1", "A", "NAT.divide", 1, "1"), s("2", "A", "INT.add", 1, "1"), s("3", "A", "ORD.paren", 1, "1"), s("4", "A", "FRA.add", 1, "1"),
    s("5", "A", "FRA.div", 1, "1"), s("6", "A", "POW.samebase", 1, "1"), s("7", "A", "DEC.add", 1, "1"), s("8", "A", "DEC.order", 2, "1"), s("9", "D", "APP.data", 1, "2", "museum"),
  ] },
  { id: "unit_DEC", name: "Control de números decimales", minutes: 25, slots: [
    s("order", "A", "DEC.order", 2, "1"), s("round", "A", "DEC.round", 2, "1"), s("add", "A", "DEC.add", 2, "1"), s("sub", "A", "DEC.sub", 2, "1"),
    s("mul", "A", "DEC.mul", 2, "1"), s("div", "A", "DEC.divdec", 2, "1"), s("conv1", "A", "DEC.convert", 2, "0.5"), s("conv2", "A", "DEC.fromfrac", 2, "0.5"),
    s("mixed", "A", "DEC.mixed", 2, "1"), s("problem", "D", "APP.multistep", 2, "2", "shopping"),
  ] },
  { id: "unit_FRA", name: "Control de fracciones", minutes: 25, slots: [
    s("equiv", "A", "FRA.equiv", 2, "1"), s("reduce", "A", "FRA.reduce", 2, "1"), s("add", "A", "FRA.add", 2, "1"), s("sub", "A", "FRA.sub", 2, "1"),
    s("mul", "A", "FRA.mul", 2, "1"), s("div", "A", "FRA.div", 2, "1"), s("mixed", "A", "FRA.mixed", 2, "2"), s("problem", "D", "APP.prices", 2, "2", "bottle"),
  ] },
  { id: "unit_NAT", name: "Control de números naturales", minutes: 25, slots: [
    s("mul", "A", "NAT.mul", 2, "2"), s("div", "A", "NAT.divide", 2, "2"), s("rem", "A", "NAT.remainder", 2, "2"), s("est", "A", "NAT.estimate", 2, "2"), s("problem", "D", "APP.operation", 2, "2"),
  ] },
  { id: "unit_INT", name: "Control de números enteros", minutes: 25, slots: [
    s("order", "A", "INT.order", 2, "2"), s("add", "A", "INT.add", 2, "2"), s("sub", "A", "INT.sub", 2, "2"), s("mul", "A", "INT.mul", 2, "1"), s("div", "A", "INT.div", 2, "1"), s("mixed", "A", "INT.mixed", 2, "2"),
  ] },
  { id: "unit_DIV", name: "Control de divisibilidad", minutes: 25, slots: [
    s("rules", "A", "DIV.rules", 2, "2"), s("factor", "A", "DIV.factor", 2, "2"), s("gcd", "A", "DIV.gcd2", 2, "2"), s("lcm", "A", "DIV.lcm2", 2, "2"), s("problem", "D", "APP.sharing", 2, "2"),
  ] },
  { id: "unit_POW", name: "Control de potencias", minutes: 25, slots: [
    s("value", "A", "POW.value", 2, "2"), s("same", "A", "POW.samebase", 2, "2"), s("nested", "A", "POW.nested", 2, "2"), s("sign", "A", "POW.sign", 2, "2"), s("root", "A", "POW.root", 2, "2"),
  ] },
  { id: "term45", name: "Examen trimestral", minutes: 45, slots: TERM },
  { id: "intensive45", name: "Simulacro trimestral intensivo", minutes: 45, slots: TERM.map((x) => ({ ...x, level: Math.min(3, x.level + 1) as Difficulty })) },
];

export const BLUEPRINTS: Blueprint[] = DEFS.map((d) => ({ ...d, slots: d.slots.map((x) => ({ ...x, points: Q.parseDecimal(x.points) })) }));
export function getBlueprint(id: BlueprintId): Blueprint {
  const bp = BLUEPRINTS.find((b) => b.id === id);
  if (!bp) throw new Error(`unknown blueprint ${id}`);
  return bp;
}
export const isBlueprintId = (x: string): x is BlueprintId => BLUEPRINTS.some((b) => b.id === x);

const unitOf = (familyId: string) => familyId.split(".")[0] as UnitId;
const TEN = Q.of(10);

/** Share of points per difficulty level (for the 40/45/15 check). */
export function difficultyShare(bp: Blueprint): Record<number, number> {
  const out: Record<number, Q> = {};
  for (const sl of bp.slots) out[sl.level] = (out[sl.level] ?? Q.ZERO).add(sl.points);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.div(TEN).toNumber()]));
}

/** Freeze an exam: drop slots of disabled units, rescale to exactly 10, assign a fresh seed per slot. */
export function buildExam(bp: Blueprint, enabledUnits: UnitId[], seed: string): { blueprintId: BlueprintId; minutes: number; slots: Slot[] } {
  // Only the term exam drops units the student has not covered; a unit paper is chosen for its unit.
  const enabled = enabledUnits.length && !bp.id.startsWith("unit_") ? new Set(enabledUnits) : null;
  let slots = bp.slots.filter((x) => !enabled || enabled.has(unitOf(x.familyId)) || ["APP", "COM", "PAT"].includes(unitOf(x.familyId)));
  if (slots.length === 0) slots = bp.slots;
  const total = slots.reduce((a, x) => a.add(x.points), Q.ZERO);
  const factor = TEN.div(total);
  for (const x of slots) if (!getFamily(x.familyId)) throw new Error(`blueprint ${bp.id} uses unknown family ${x.familyId}`);
  return { blueprintId: bp.id, minutes: bp.minutes, slots: slots.map((x) => ({ ...x, points: x.points.mul(factor), seed: `${seed}:${x.id}` })) };
}

/** Exact share of a slot earned, from part points. */
export function scoreFromGrade(g: GradeResult | undefined): Q {
  if (!g) return Q.ZERO;
  if (g.parts) {
    const ps = Object.values(g.parts);
    const max = ps.reduce((s, p) => s + p.max, 0);
    return max ? Q.of(ps.reduce((s, p) => s + p.points, 0), max) : Q.ZERO;
  }
  return g.correct ? Q.ONE : Q.ZERO;
}

import { criterionLevel } from "./rubric";
export { levelFrom80, BAND, SCORING_VERSION } from "./rubric";

export type CriterionScore = { points: Q; max: Q; pct: number | null; points80: number | null; level: number | null };
export type ExamScore = { raw: Q; max: Q; grade10: number; byCriterion: Record<Criterion, CriterionScore>; bySlot: Record<string, { earned: Q; max: Q }> };

export function scoreExam(slots: Slot[], grades: Record<string, GradeResult>): ExamScore {
  const empty = (): CriterionScore => ({ points: Q.ZERO, max: Q.ZERO, pct: null, points80: null, level: null });
  const by: ExamScore["byCriterion"] = { A: empty(), B: empty(), C: empty(), D: empty() };
  const bySlot: ExamScore["bySlot"] = {};
  let raw = Q.ZERO, max = Q.ZERO;
  for (const sl of slots) {
    const earned = sl.points.mul(scoreFromGrade(grades[sl.id]));
    bySlot[sl.id] = { earned, max: sl.points };
    raw = raw.add(earned); max = max.add(sl.points);
    by[sl.criterion].points = by[sl.criterion].points.add(earned);
    by[sl.criterion].max = by[sl.criterion].max.add(sl.points);
  }
  for (const c of Object.keys(by) as Criterion[]) {
    if (by[c].max.isZero()) continue;
    const share = by[c].points.div(by[c].max);
    by[c].pct = Math.round(share.toNumber() * 1000) / 10;
    const lv = criterionLevel(by[c].points.toString(), by[c].max.toString())!;
    by[c].points80 = lv.points80;
    by[c].level = lv.level;
  }
  return { raw, max, grade10: Math.round(raw.div(max.isZero() ? Q.ONE : max).mul(TEN).toNumber() * 100) / 100, byCriterion: by, bySlot };
}
