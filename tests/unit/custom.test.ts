import { describe, expect, test } from "vitest";
import { customExercise, parseCustomQuestion, CUSTOM_FAMILY } from "@/engine/custom";
import { expandPaper, parsePaperSlots, MAX_PAPER_QUESTIONS } from "@/engine/papers";
import { toPublic } from "@/engine/registry";
import { grade } from "@/engine/grading";
import "@/engine/families";

const num = (value: string, require: "any" | "integer" | "decimal" | "reducedFraction" = "any") =>
  parseCustomQuestion({ skillId: "FRA.equiv", level: 1, prompt: "What is 3/4 as a number?", answer: { kind: "number", value, require }, workedSolution: ["3 ÷ 4 = 0,75"] });
const mc = () =>
  parseCustomQuestion({ skillId: "DEC.order", level: 2, prompt: "Pick the largest.", answer: { kind: "choice", choices: [{ text: "0,5", correct: false }, { text: "0,75", correct: true }, { text: "0,7", correct: false }] }, workedSolution: [] });

describe("customExercise", () => {
  test("public payload carries no answer, solution or correctness", () => {
    const q = mc();
    const e = customExercise({ id: "11111111-1111-1111-1111-111111111111", ...q }, "s1");
    const pub = JSON.stringify(toPublic(e));
    expect(pub).not.toContain("correct");
    expect(pub).not.toContain("choiceIds");
    expect(pub).not.toContain("workedSolution");
    expect(e.familyId).toBe(CUSTOM_FAMILY);
    expect(e.templateKey).toBe("custom:11111111-1111-1111-1111-111111111111");
    expect(toPublic(e).templateId).not.toContain("1111");
    expect(e.skillIds).toEqual(["DEC.order"]);
  });

  test("choice ids are fresh per seed and the correct one does not sit at a fixed position", () => {
    const q = { id: "22222222-2222-2222-2222-222222222222", ...mc() };
    const positions = new Map<number, number>();
    const ids = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const e = customExercise(q, `seed${i}`);
      const spec = e.answer as { kind: "choice"; choiceIds: string[] };
      const pos = e.choices!.findIndex((c) => c.id === spec.choiceIds[0]);
      expect(e.choices![pos]!.text).toBe("0,75");
      positions.set(pos, (positions.get(pos) ?? 0) + 1);
      for (const c of e.choices!) ids.add(c.id);
    }
    expect(Math.max(...positions.values()) / 60).toBeLessThan(0.6);
    expect(ids.size).toBeGreaterThan(10);
  });

  test("number answers grade with the real grader in every accepted form", () => {
    const e = customExercise({ id: "33333333-3333-3333-3333-333333333333", ...num("0,75") }, "s");
    for (const text of ["0,75", "3/4", ".75", "0.75"]) expect(grade(e.answer, { text }, []).correct, text).toBe(true);
    expect(grade(e.answer, { text: "0,7" }, []).correct).toBe(false);
  });

  test("required form is enforced", () => {
    const e = customExercise({ id: "44444444-4444-4444-4444-444444444444", ...num("3/4", "reducedFraction") }, "s");
    expect(grade(e.answer, { text: "3/4" }, []).correct).toBe(true);
    expect(grade(e.answer, { text: "6/8" }, []).correct).toBe(false);
    expect(e.answerFormat).toBe("fracción irreducible");
  });

  test("validation rejects bad questions", () => {
    expect(() => num("abc")).toThrow();
    expect(() => num("2,5", "integer")).toThrow();
    expect(() => parseCustomQuestion({ skillId: "NOPE.x", level: 1, prompt: "x", answer: { kind: "number", value: "1", require: "any" }, workedSolution: [] })).toThrow();
    expect(() => parseCustomQuestion({ skillId: "DEC.order", level: 1, prompt: "x".repeat(601), answer: { kind: "number", value: "1", require: "any" }, workedSolution: [] })).toThrow();
    expect(() => parseCustomQuestion({ skillId: "DEC.order", level: 1, prompt: "x", answer: { kind: "choice", choices: [{ text: "a", correct: true }] }, workedSolution: [] })).toThrow();
    expect(() => parseCustomQuestion({ skillId: "DEC.order", level: 1, prompt: "x", answer: { kind: "choice", choices: [{ text: "a", correct: true }, { text: "b", correct: true }] }, workedSolution: [] })).toThrow();
    expect(() => parseCustomQuestion({ skillId: "DEC.order", level: 1, prompt: "x", answer: { kind: "choice", choices: [{ text: "a", correct: true }, { text: "a", correct: false }] }, workedSolution: [] })).toThrow();
  });
});

describe("paper expansion", () => {
  test("bank blocks and own questions expand and rescale to exactly 10", () => {
    const slots = parsePaperSlots([
      { kind: "bank", skillId: "DEC.order", level: 2, count: 3, criterion: "A", points: "1" },
      { kind: "question", questionId: "55555555-5555-5555-5555-555555555555", criterion: "D", points: "2" },
    ]);
    const out = expandPaper(slots, "seed");
    expect(out).toHaveLength(4);
    const total = out.reduce((a, s) => a.add(s.points), out[0]!.points.sub(out[0]!.points));
    expect(total.toString()).toBe("10");
    expect(out[3]).toMatchObject({ kind: "question", questionId: "55555555-5555-5555-5555-555555555555", criterion: "D" });
    for (const s of out.slice(0, 3)) expect(s.kind === "bank" && s.familyId).toBeTruthy();
    expect(new Set(out.map((s) => s.id)).size).toBe(4);
  });

  test("limits: unknown skill, too many questions, empty paper", () => {
    expect(() => parsePaperSlots([{ kind: "bank", skillId: "NOPE.x", level: 1, count: 1, criterion: "A", points: "1" }])).toThrow();
    expect(() => parsePaperSlots([])).toThrow();
    const many = Array.from({ length: 4 }, () => ({ kind: "bank" as const, skillId: "DEC.order", level: 1, count: 10, criterion: "A" as const, points: "1" }));
    expect(MAX_PAPER_QUESTIONS).toBe(30);
    expect(() => parsePaperSlots(many)).toThrow();
    expect(() => parsePaperSlots([{ kind: "bank", skillId: "DEC.order", level: 1, count: 1, criterion: "A", points: "0" }])).toThrow();
  });
});
