import { describe, expect, test } from "vitest";
import { grade } from "@/engine/grading";
import { Q } from "@/math/rational";
import type { AnswerSpec, ErrorSignature, SimpleSpec } from "@/engine/types";
import { register, instantiate, toPublic, type Family } from "@/engine/registry";

const num = (q: Q, require?: "integer" | "decimal" | "reducedFraction" | "any"): SimpleSpec => ({ kind: "number", value: q.toJSON(), require });

describe("grade number", () => {
  test("unreduced fraction when irreducible required → reduce, not wrong value", () => {
    const g = grade(num(Q.of(3, 4), "reducedFraction"), { text: "6/8" }, []);
    expect(g).toMatchObject({ correct: false, formOk: false, message: "reduce", matchedTags: [] });
  });
  test("decimal equivalents accepted", () => {
    for (const t of ["0,84", "0.840", ".84"]) expect(grade(num(Q.of(21, 25), "decimal"), { text: t }, []).correct).toBe(true);
  });
  test("decimal required but fraction given", () => {
    expect(grade(num(Q.of(7, 20), "decimal"), { text: "7/20" }, [])).toMatchObject({ correct: false, formOk: false, message: "format_decimal" });
  });
  test("invalid input flagged, not wrong", () => {
    expect(grade(num(Q.of(1)), { text: "0,84.0" }, [])).toMatchObject({ correct: false, invalid: true, message: "invalid_input" });
  });
  test("misconception signature matched", () => {
    const sigs: ErrorSignature[] = [{ tag: "CON_FRAC_ADD_DEN", candidate: Q.of(4, 10).toJSON() }];
    const g = grade(num(Q.of(11, 12), "reducedFraction"), { text: "4/10" }, sigs);
    expect(g.correct).toBe(false);
    expect(g.matchedTags).toEqual(["CON_FRAC_ADD_DEN"]);
  });
  test("integer answers are fine under reducedFraction", () => {
    expect(grade(num(Q.of(6), "reducedFraction"), { text: "6" }, []).correct).toBe(true);
  });
});

describe("format problems are messages, not wrong answers", () => {
  test("2.500 for 2500 asks to drop the thousands separator", () => {
    expect(grade(num(Q.of(2500)), { text: "2.500" }, [])).toMatchObject({ correct: false, invalid: true, message: "thousands_separator" });
  });
  test("a whole-number answer written as 4/2 is a format message, not an attempt", () => {
    expect(grade(num(Q.of(2), "integer"), { text: "4/2" }, [])).toMatchObject({ correct: false, invalid: true, message: "format_integer" });
    expect(grade(num(Q.of(2), "integer"), { text: "5/2" }, [])).toMatchObject({ correct: false, formOk: true });
  });
});

describe("grade other kinds", () => {
  test("quotient/remainder requires 0 ≤ r < divisor", () => {
    const spec: AnswerSpec = { kind: "quotientRemainder", quotient: "36", remainder: "5", divisor: "12" };
    expect(grade(spec, { quotient: "36", remainder: "5" }, []).correct).toBe(true);
    expect(grade(spec, { quotient: "35", remainder: "17" }, [])).toMatchObject({ correct: false, message: "remainder_too_big" });
  });
  test("order exact", () => {
    const spec: AnswerSpec = { kind: "order", itemIds: ["a", "b", "c"] };
    expect(grade(spec, { ids: ["a", "b", "c"] }, []).correct).toBe(true);
    expect(grade(spec, { ids: ["b", "a", "c"] }, []).correct).toBe(false);
    expect(grade(spec, { ids: ["a", "b"] }, []).invalid).toBe(true);
  });
  test("multi-choice exact set", () => {
    const spec: AnswerSpec = { kind: "choice", choiceIds: ["x", "y"], exactSet: true };
    expect(grade(spec, { ids: ["y", "x"] }, []).correct).toBe(true);
    expect(grade(spec, { ids: ["x"] }, []).correct).toBe(false);
  });
  test("factorization any order", () => {
    const spec: AnswerSpec = { kind: "factorization", factors: [{ prime: "2", exp: 3 }, { prime: "3", exp: 2 }] };
    expect(grade(spec, { text: "3^2·2^3" }, []).correct).toBe(true);
    expect(grade(spec, { text: "2^3·3" }, []).correct).toBe(false);
  });
  test("expression by exact coefficients", () => {
    const spec: AnswerSpec = { kind: "expression", grammar: "quadraticN", canonicalCoefficients: [Q.of(0).toJSON(), Q.of(1).toJSON(), Q.of(1).toJSON()] };
    expect(grade(spec, { text: "n(n+1)" }, []).correct).toBe(true);
    expect(grade(spec, { text: "n^2+n" }, []).correct).toBe(true);
    expect(grade(spec, { text: "2n" }, []).correct).toBe(false);
  });
  test("steps graded per part with carry-forward", () => {
    const spec: AnswerSpec = {
      kind: "steps",
      parts: [
        { id: "bus", spec: num(Q.of(4)), points: 1 },
        { id: "total", spec: num(Q.of(9)), points: 1, carry: { from: "bus", op: "add", operand: Q.of(5).toJSON() } },
      ],
    };
    const g = grade(spec, { parts: { bus: { text: "19,2" }, total: { text: "24,2" } } }, [], { guidedCarryForward: true });
    expect(g.correct).toBe(false);
    expect(g.parts!.bus!.correct).toBe(false);
    expect(g.parts!.total!.correct).toBe(false);
    expect(g.parts!.total!.consistent).toBe(true);
    expect(g.parts!.total!.points).toBe(1);
    const strict = grade(spec, { parts: { bus: { text: "19,2" }, total: { text: "24,2" } } }, []);
    expect(strict.parts!.total!.points).toBe(0);
    expect(strict.parts!.total!.consistent).toBe(true);
    expect(grade(spec, { parts: { bus: { text: "4" }, total: { text: "9" } } }, []).score).toBe(1);
  });
});

describe("registry", () => {
  const fam: Family = {
    id: "TEST.fam", skillIds: ["NAT.tables"], levels: [1], variants: ["a"],
    generate(r) {
      const a = r.int(2, 9), b = r.int(2, 9);
      return { prompt: "Multiply", interaction: "number", answer: num(Q.of(a * b), "integer"), hints: ["h"], workedSolution: [`${a}×${b}`],
        errorSignatures: [], params: { a, b }, estimatedSeconds: 5 };
    },
  };
  register(fam);
  test("instantiate is reproducible", () => {
    expect(instantiate("TEST.fam", 1, "seed1")).toEqual(instantiate("TEST.fam", 1, "seed1"));
  });
  test("public payload leaks nothing private", () => {
    const pub = JSON.stringify(toPublic(instantiate("TEST.fam", 1, "seed1")));
    for (const k of ["answer", "seed", "hints", "workedSolution", "errorSignatures", "params", "fingerprint"]) expect(pub).not.toContain(`"${k}"`);
  });
});
