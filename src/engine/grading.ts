import { Q } from "@/math/rational";
import { parseNumberInput } from "@/math/parse";
import { parseFactorization, factorsEqual } from "@/math/numtheory";
import { parsePolyN } from "@/math/expr";
import type { AnswerSpec, Carry, ErrorSignature, ErrorTag, SimpleSpec, StepSpecPart } from "./types";

export type GradeMessage =
  | "reduce" | "format_decimal" | "format_integer" | "format_fraction" | "invalid_input" | "thousands_separator" | "remainder_too_big" | "incomplete" | "not_prime" | "powers";

export type PartGrade = { correct: boolean; formOk: boolean; consistent?: boolean; points: number; max: number; message?: GradeMessage; invalid?: boolean };

export type GradeResult = {
  correct: boolean;
  formOk: boolean;
  /** Input could not be read; ask again without counting. */
  invalid?: boolean;
  message?: GradeMessage;
  /** 0..1 share of the points. */
  score: number;
  parts?: Record<string, PartGrade>;
  matchedTags: ErrorTag[];
};

type Simple = { correct: boolean; formOk: boolean; invalid?: boolean; message?: GradeMessage; value?: Q; matched: ErrorTag[] };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const textOf = (input: unknown): string | null => (isObj(input) && typeof input.text === "string" ? input.text : null);
const idsOf = (input: unknown): string[] | null =>
  isObj(input) && Array.isArray(input.ids) && input.ids.every((x) => typeof x === "string") ? (input.ids as string[]) : null;
const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join("\u0000") === [...b].sort().join("\u0000");
const sameSeq = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const asQ = (c: unknown): Q | null => {
  try {
    return isObj(c) && typeof c.numerator === "string" && typeof c.denominator === "string" ? Q.fromJSON(c as never) : null;
  } catch { return null; }
};

function matchSigs(sigs: ErrorSignature[], partId: string | undefined, pred: (cand: unknown) => boolean): ErrorTag[] {
  const tags = sigs.filter((s) => s.partId === partId && pred(s.candidate)).map((s) => s.tag);
  return [...new Set(tags)];
}

function gradeSimple(spec: SimpleSpec, input: unknown, sigs: ErrorSignature[], partId?: string): Simple {
  switch (spec.kind) {
    case "number": {
      const t = textOf(input);
      const p = t === null ? null : parseNumberInput(t);
      if (!p || !p.ok) return { correct: false, formOk: false, invalid: true, message: !p || p.reason !== "ambiguous_separator" || t!.includes(",") ? "invalid_input" : "thousands_separator", matched: [] };
      const target = Q.fromJSON(spec.value);
      if (!p.value.eq(target)) {
        return { correct: false, formOk: true, value: p.value, matched: matchSigs(sigs, partId, (c) => { const q = asQ(c); return q !== null && q.eq(p.value); }) };
      }
      const req = spec.require ?? "any";
      let message: GradeMessage | undefined;
      // Right value in the wrong form for a whole-number answer: a format message, never a wrong attempt.
      if (req === "integer" && p.form !== "integer") return { correct: false, formOk: false, invalid: true, message: "format_integer", value: p.value, matched: [] };
      if (req === "decimal" && p.form === "fraction") message = "format_decimal";
      if (req === "reducedFraction") {
        if (p.form === "decimal" && !target.isInteger()) message = "format_fraction";
        else if (p.form === "fraction" && !p.reduced) message = "reduce";
      }
      return message ? { correct: false, formOk: false, message, value: p.value, matched: [] } : { correct: true, formOk: true, value: p.value, matched: [] };
    }
    case "order": {
      const ids = idsOf(input);
      if (!ids || !sameSet(ids, spec.itemIds)) return { correct: false, formOk: false, invalid: true, message: "incomplete", matched: [] };
      const ok = sameSeq(ids, spec.itemIds);
      return { correct: ok, formOk: true, matched: ok ? [] : matchSigs(sigs, partId, (c) => Array.isArray(c) && sameSeq(c as string[], ids)) };
    }
    case "choice": {
      const ids = idsOf(input);
      if (!ids || ids.length === 0) return { correct: false, formOk: false, invalid: true, message: "incomplete", matched: [] };
      const ok = spec.exactSet ? sameSet(ids, spec.choiceIds) : ids.length === 1 && spec.choiceIds.includes(ids[0]!);
      return { correct: ok, formOk: true, matched: ok ? [] : matchSigs(sigs, partId, (c) => Array.isArray(c) && sameSet(c as string[], ids)) };
    }
    case "quotientRemainder": {
      if (!isObj(input) || typeof input.quotient !== "string" || typeof input.remainder !== "string") return { correct: false, formOk: false, invalid: true, message: "invalid_input", matched: [] };
      const qp = parseNumberInput(input.quotient);
      const rp = parseNumberInput(input.remainder);
      if (!qp.ok || !rp.ok || qp.form !== "integer" || rp.form !== "integer") return { correct: false, formOk: false, invalid: true, message: "invalid_input", matched: [] };
      const d = BigInt(spec.divisor);
      const r = rp.value.n;
      if (r < 0n || r >= d) return { correct: false, formOk: true, message: "remainder_too_big", matched: ["CON_REMAINDER"] };
      const ok = qp.value.n === BigInt(spec.quotient) && r === BigInt(spec.remainder);
      return { correct: ok, formOk: true, matched: ok ? [] : matchSigs(sigs, partId, (c) => isObj(c) && c.quotient === qp.value.n.toString() && c.remainder === r.toString()) };
    }
    case "factorization": {
      const t = textOf(input);
      const p = t === null ? null : parseFactorization(t);
      if (!p) return { correct: false, formOk: false, invalid: true, message: "invalid_input", matched: [] };
      if (!p.ok) return p.reason === "not_prime" ? { correct: false, formOk: false, message: "not_prime", matched: [] } : { correct: false, formOk: false, invalid: true, message: "invalid_input", matched: [] };
      const expected = spec.factors.map((f) => ({ prime: BigInt(f.prime), exp: f.exp }));
      const same = factorsEqual(p.factors, expected);
      // Right value, but repeated factors (2 · 2 · 3) instead of powers (2² · 3): a form message, not a wrong attempt.
      if (same && p.repeated) return { correct: false, formOk: false, message: "powers", matched: [] };
      return { correct: same, formOk: true, matched: [] };
    }
    case "expression": {
      const t = textOf(input);
      const max = spec.grammar === "quadraticN" ? 2 : spec.grammar === "linearN" ? 1 : 2;
      const p = t === null ? null : parsePolyN(t, max);
      if (!p || !p.ok) return { correct: false, formOk: false, invalid: true, message: "invalid_input", matched: [] };
      const exp = spec.canonicalCoefficients.map((c) => Q.fromJSON(c));
      const ok = Array.from({ length: Math.max(exp.length, p.coeffs.length) }, (_, i) => (p.coeffs[i] ?? Q.ZERO).eq(exp[i] ?? Q.ZERO)).every(Boolean);
      return { correct: ok, formOk: true, matched: [] };
    }
  }
}

function applyCarry(c: Carry, v: Q): Q | null {
  const o = Q.fromJSON(c.operand);
  try {
    switch (c.op) {
      case "add": return v.add(o);
      case "sub": return v.sub(o);
      case "mul": return v.mul(o);
      case "div": return v.div(o);
      case "rsub": return o.sub(v);
      case "rdiv": return o.div(v);
    }
  } catch { return null; }
}

function gradeSteps(parts: StepSpecPart[], input: unknown, sigs: ErrorSignature[], guided: boolean): GradeResult {
  const given = isObj(input) && isObj(input.parts) ? (input.parts as Record<string, unknown>) : {};
  const out: Record<string, PartGrade> = {};
  const values: Record<string, Q | undefined> = {};
  const tags = new Set<ErrorTag>();
  let earned = 0;
  let total = 0;
  for (const part of parts) {
    total += part.points;
    const g = gradeSimple(part.spec, given[part.id], sigs, part.id);
    values[part.id] = g.value;
    g.matched.forEach((t) => tags.add(t));
    let consistent: boolean | undefined;
    if (!g.correct && part.carry && g.value && part.spec.kind === "number") {
      const prev = values[part.carry.from];
      const exp = prev ? applyCarry(part.carry, prev) : null;
      consistent = exp !== null && exp.eq(g.value);
    }
    const points = g.correct || (guided && consistent) ? part.points : 0;
    earned += points;
    out[part.id] = { correct: g.correct, formOk: g.formOk, consistent, points, max: part.points, message: g.message, invalid: g.invalid };
  }
  const allCorrect = Object.values(out).every((p) => p.correct);
  const anyInvalid = Object.values(out).some((p) => p.invalid);
  return {
    correct: allCorrect,
    formOk: Object.values(out).every((p) => p.formOk || p.invalid),
    invalid: anyInvalid && Object.values(out).every((p) => p.invalid) ? true : undefined,
    score: total ? earned / total : 0,
    parts: out,
    matchedTags: [...tags],
  };
}

/** Deterministic grading. Never evaluates learner code. */
export function grade(spec: AnswerSpec, input: unknown, sigs: ErrorSignature[], opts: { guidedCarryForward?: boolean } = {}): GradeResult {
  if (spec.kind === "steps") return gradeSteps(spec.parts, input, sigs, Boolean(opts.guidedCarryForward));
  const g = gradeSimple(spec, input, sigs);
  return { correct: g.correct, formOk: g.formOk, invalid: g.invalid, message: g.message, score: g.correct ? 1 : 0, matchedTags: g.matched };
}

/** Canonical correct input for a spec — used by tests and by "show answer" review. */
export function canonicalInput(spec: AnswerSpec): unknown {
  switch (spec.kind) {
    case "number": {
      const v = Q.fromJSON(spec.value);
      const req = spec.require ?? "any";
      if (req === "reducedFraction" || (!v.isFiniteDecimal())) return { text: v.toString() };
      const scale = v.decimalScale()!;
      const neg = v.n < 0n;
      const abs = neg ? -v.n : v.n;
      const digits = ((abs * 10n ** BigInt(scale)) / v.d).toString().padStart(scale + 1, "0");
      return { text: (neg ? "-" : "") + (scale ? `${digits.slice(0, -scale)},${digits.slice(-scale)}` : digits) };
    }
    case "order": return { ids: spec.itemIds };
    case "choice": return { ids: spec.choiceIds.slice(0, spec.exactSet ? undefined : 1) };
    case "quotientRemainder": return { quotient: spec.quotient, remainder: spec.remainder };
    case "factorization": return { text: spec.factors.map((f) => `${f.prime}^${f.exp}`).join("·") };
    case "expression": {
      const c = spec.canonicalCoefficients.map((x) => Q.fromJSON(x));
      const term = (q: Q, pow: string) => `(${q.toString()})${pow}`;
      return { text: c.map((q, i) => term(q, i === 0 ? "" : i === 1 ? "n" : "n^2")).join("+") };
    }
    case "steps": return { parts: Object.fromEntries(spec.parts.map((p) => [p.id, canonicalInput(p.spec)])) };
  }
}
