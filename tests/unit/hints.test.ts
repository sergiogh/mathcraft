import { describe, expect, test } from "vitest";
import { hintLadder, hintCost, nextRungCost } from "@/engine/hints";
import { xpForAttempt } from "@/engine/xp";
import type { AnswerSpec } from "@/engine/types";

const num = (n: string) => ({ kind: "number" as const, value: { numerator: n, denominator: "1" } });
const NUM = { familyId: "NAT.test", answer: num("0") };

describe("hintLadder", () => {
  test("single-line solution masks the result but keeps the why", () => {
    const l = hintLadder({ ...NUM, hints: ["4 · 4 significa 4 grupos de 4."], workedSolution: ["4 · 4 = 16 → 4 grupos de 4", "Resultado: 16"] });
    expect(l).toEqual([
      { kind: "hint", label: "Pista", text: "4 · 4 significa 4 grupos de 4." },
      { kind: "step", label: "Paso 1 de 1", text: "4 · 4 = ? → 4 grupos de 4" },
    ]);
  });
  test("intermediate results stay, the last calculation is masked", () => {
    const l = hintLadder({ ...NUM, hints: [], workedSolution: ["58 − 40 = 18 → resta primero el número redondo", "18 − 3 = 15 → resta lo que faltaba", "Resultado: 15"] });
    expect(l.map((r) => r.text)).toEqual(["58 − 40 = 18 → resta primero el número redondo", "18 − 3 = ? → resta lo que faltaba"]);
    expect(l.map((r) => r.label)).toEqual(["Paso 1 de 2", "Paso 2 de 2"]);
  });
  test("drops Resultado and Comprobación lines", () => {
    const l = hintLadder({ ...NUM, hints: ["a", "b"], workedSolution: ["104 : 8 = 13 → divide cifra a cifra", "Resultado: 13", "Comprobación: 13 · 8 = 104"] });
    expect(l.map((r) => r.label)).toEqual(["Pista", "Pista 2", "Paso 1 de 1"]);
    expect(l[2]!.text).toBe("104 : 8 = ? → divide cifra a cifra");
  });
  test("a state-only line equal to the result becomes ?", () => {
    const l = hintLadder({ ...NUM, hints: [], workedSolution: ["27 + 8 · 2", "27 + 16 → multiplicaciones primero", "43 → sumas y restas", "Resultado: 43"] });
    expect(l.map((r) => r.text)).toEqual(["27 + 8 · 2", "27 + 16 → multiplicaciones primero", "? → sumas y restas"]);
  });
  test("masks any piece of a compound result and ≈", () => {
    const l = hintLadder({ ...NUM, hints: [], workedSolution: ["3 · 3 = 9", "27 · 3 = 81", "Resultado: 3⁴ = 81"] });
    expect(l.map((r) => r.text)).toEqual(["3 · 3 = 9", "27 · 3 = ?"]);
    expect(hintLadder({ ...NUM, hints: [], workedSolution: ["22,98 ≈ 23", "Resultado: 23"] })[0]!.text).toBe("22,98 ≈ ?");
  });
  test("empty input gives no rungs", () => {
    expect(hintLadder({ ...NUM, hints: [], workedSolution: [] })).toEqual([]);
    expect(hintLadder({ ...NUM, hints: [], workedSolution: ["Resultado: 7"] })).toEqual([]);
  });
});

describe("hintLadder: only where masking is safe", () => {
  const ws = ["56 : 8 = 7, resto 0 → el resto es menor que 8", "Resultado: cociente 7 y resto 0"];
  test("non-numeric answers get authored hints only", () => {
    const answers: AnswerSpec[] = [
      { kind: "choice" as const, choiceIds: ["a"], exactSet: true },
      { kind: "quotientRemainder" as const, quotient: "7", remainder: "0", divisor: "8" },
      { kind: "order" as const, itemIds: ["x", "y"] },
      { kind: "steps" as const, parts: [{ id: "a", spec: num("7"), points: 1 }, { id: "b", spec: { kind: "choice" as const, choiceIds: ["x"], exactSet: true }, points: 1 }] },
    ];
    for (const answer of answers) expect(hintLadder({ familyId: "X", answer, hints: ["h"], workedSolution: ws }).map((r) => r.kind)).toEqual(["hint"]);
  });
  test("custom guardian questions never show their solution as hints", () => {
    expect(hintLadder({ familyId: "CUSTOM", answer: num("36"), hints: [], workedSolution: ["La respuesta es 36"] })).toEqual([]);
  });
  test("the numeric answer is masked even without a Resultado line", () => {
    const l = hintLadder({ familyId: "X", answer: num("36"), hints: [], workedSolution: ["12 · 3 = 36 → tres docenas", "otra cosa"] });
    expect(l[0]!.text).toBe("12 · 3 = ? → tres docenas");
  });
});

test("multi-part numeric answers mask every part value", () => {
  const l = hintLadder({ familyId: "X", answer: { kind: "steps", parts: [{ id: "a", spec: num("12"), points: 1 }, { id: "b", spec: num("30"), points: 1 }] }, hints: [],
    workedSolution: ["60 : 5 = 12 → por persona", "12 + 18 = 30 → total", "Resultado: 30 €"] });
  expect(l.map((r) => r.text)).toEqual(["60 : 5 = ? → por persona", "12 + 18 = ? → total"]);
});

describe("hintCost", () => {
  test("first rung is free", () => expect(hintCost(1, 4)).toEqual({ paid: 0, xpPenalty: 0, independent: true }));
  test("nothing opened", () => expect(hintCost(0, 4)).toEqual({ paid: 0, xpPenalty: 0, independent: true }));
  test("mastery kept up to half the paid rungs", () => {
    expect(hintCost(3, 5)).toEqual({ paid: 2, xpPenalty: 6, independent: true });
    expect(hintCost(4, 5).independent).toBe(false);
    expect(hintCost(2, 2).independent).toBe(false);
  });
  test("next rung cost", () => {
    expect(nextRungCost(0, 3)).toEqual({ xpCost: 0, losesMastery: false });
    expect(nextRungCost(1, 3)).toEqual({ xpCost: 3, losesMastery: false });
    expect(nextRungCost(2, 4)).toEqual({ xpCost: 3, losesMastery: true });
    expect(nextRungCost(3, 3)).toBeNull();
  });
});

describe("xp with paid hints", () => {
  test("−3 per paid rung, floor 2, no recovery", () => {
    expect(xpForAttempt({ correct: true, independent: true, level: 1, guided: false, paidHints: 2 })).toEqual([{ type: "answer", points: 4 }]);
    expect(xpForAttempt({ correct: true, independent: true, level: 1, guided: false, paidHints: 5 })).toEqual([{ type: "answer", points: 2 }]);
    expect(xpForAttempt({ correct: true, independent: true, level: 1, guided: false, paidHints: 1, recovery: true })).toEqual([{ type: "answer", points: 7 }]);
  });
});
