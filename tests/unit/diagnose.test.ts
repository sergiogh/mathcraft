import { describe, expect, test } from "vitest";
import { diagnose, feedbackFor, LESSONS, BANNED_WORDS } from "@/engine/diagnose";
import type { GradeResult } from "@/engine/grading";
import type { ErrorTag } from "@/engine/types";

const g = (o: Partial<GradeResult>): GradeResult => ({ correct: false, formOk: true, score: 0, matchedTags: [], ...o });
const ALL_TAGS: ErrorTag[] = ["CON_FRAC_ADD_DEN", "CON_FRAC_DIV_INVERSE", "CON_FRAC_NOT_REDUCED", "CON_POWER_MULT", "CON_POWER_QUOTIENT", "CON_POWER_NESTED", "CON_SIGN", "CON_PRECEDENCE", "CON_DEC_ALIGN", "CON_DEC_COMPARE", "CON_DEC_SCALE", "CON_DEC_ROUND", "CON_GCD_LCM_SWAP", "CON_REMAINDER", "READ_WRONG_DATA", "READ_WRONG_OPERATION", "CAL_ARITHMETIC", "COM_MISSING_STEP", "COM_UNIT", "UNKNOWN"];

describe("diagnose", () => {
  test("single matched tag is confident", () => {
    expect(diagnose(g({ matchedTags: ["CON_FRAC_ADD_DEN"] }))).toEqual({ tags: ["CON_FRAC_ADD_DEN"], confident: true });
  });
  test("multiple hypotheses are recorded but not asserted", () => {
    const d = diagnose(g({ matchedTags: ["CON_SIGN", "CON_PRECEDENCE"] }));
    expect(d.confident).toBe(false);
    expect(d.tags).toEqual(["CON_SIGN", "CON_PRECEDENCE"]);
  });
  test("no match → UNKNOWN; correct or form issue → no tags", () => {
    expect(diagnose(g({}))).toEqual({ tags: ["UNKNOWN"], confident: false });
    expect(diagnose(g({ correct: true, score: 1 })).tags).toEqual([]);
    expect(diagnose(g({ formOk: false, message: "reduce" })).tags).toEqual([]);
  });
  test("every tag has a lesson with a rule and steps", () => {
    for (const t of ALL_TAGS) {
      expect(LESSONS[t], t).toBeDefined();
      expect(LESSONS[t].rule.length).toBeGreaterThan(10);
      expect(LESSONS[t].steps.length).toBeGreaterThan(0);
    }
  });
  test("feedback names the misconception only when confident and is never condescending", () => {
    const conf = feedbackFor(g({ matchedTags: ["CON_FRAC_ADD_DEN"] }), diagnose(g({ matchedTags: ["CON_FRAC_ADD_DEN"] })));
    expect(conf.issue).toMatch(/denominador/i);
    const unsure = feedbackFor(g({ matchedTags: ["CON_SIGN", "CON_PRECEDENCE"] }), diagnose(g({ matchedTags: ["CON_SIGN", "CON_PRECEDENCE"] })));
    expect(unsure.issue).not.toMatch(/signo|jerarquía|orden de las operaciones/i);
    const reduce = feedbackFor(g({ formOk: false, message: "reduce" }), diagnose(g({ formOk: false, message: "reduce" })));
    expect(reduce.praise).toMatch(/valor correcto/i);
    for (const f of [conf, unsure, reduce]) for (const w of BANNED_WORDS) expect(JSON.stringify(f).toLowerCase()).not.toContain(w);
  });
  test("partially correct steps acknowledge what is right first", () => {
    const grade = g({ score: 0.5, parts: { a: { correct: true, formOk: true, points: 1, max: 1 }, b: { correct: false, formOk: true, points: 0, max: 1 } } });
    expect(feedbackFor(grade, diagnose(grade)).praise).toMatch(/1 de 2/);
  });
});

import { feedbackFor as fb2, diagnose as dg2 } from "@/engine/diagnose";
import { grade as gr2 } from "@/engine/grading";
import { Q as Q2 } from "@/math/rational";
describe("invalid-input feedback names the format problem", () => {
  test("thousands separator and whole-number format get specific copy", () => {
    const g1 = gr2({ kind: "number", value: Q2.of(2500).toJSON() }, { text: "2.500" }, []);
    expect(fb2(g1, dg2(g1)).issue).toMatch(/separador de millares/);
    const g2 = gr2({ kind: "number", value: Q2.of(2).toJSON(), require: "integer" }, { text: "4/2" }, []);
    expect(fb2(g2, dg2(g2)).issue).toMatch(/número entero/);
  });
});
