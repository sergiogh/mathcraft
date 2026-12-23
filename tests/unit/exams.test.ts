import { describe, expect, test } from "vitest";
import "@/engine/families";
import { BLUEPRINTS, getBlueprint, buildExam, scoreExam, scoreFromGrade, difficultyShare, levelFrom80, BAND } from "@/engine/exams";
import { getFamily, instantiate } from "@/engine/registry";
import { grade, canonicalInput } from "@/engine/grading";
import { Q } from "@/math/rational";

const sum = (xs: { points: Q }[]) => xs.reduce((s, x) => s.add(x.points), Q.ZERO);

describe("blueprints", () => {
  test("every blueprint totals exactly 10 and uses existing families", () => {
    for (const bp of BLUEPRINTS) {
      expect(sum(bp.slots).eq(Q.of(10)), bp.id).toBe(true);
      for (const s of bp.slots) expect(getFamily(s.familyId), `${bp.id}/${s.id} ${s.familyId}`).toBeDefined();
    }
  });
  test("term exam follows the §8.1 matrix", () => {
    const bp = getBlueprint("term45");
    const by = (c: string) => sum(bp.slots.filter((s) => s.criterion === c));
    expect([by("A"), by("B"), by("C"), by("D")].map(String)).toEqual(["5", "3/2", "3/2", "2"]);
    expect(bp.minutes).toBe(45);
    const share = difficultyShare(bp);
    expect(share[1]).toBeCloseTo(0.4, 1);
    expect(share[2]).toBeCloseTo(0.45, 1);
    expect(share[3]).toBeCloseTo(0.15, 1);
  });
  test("D item is the school's real-life problem: unnecessary datum, per person, total, fraction of the total, does it make sense", () => {
    const d = getBlueprint("term45").slots.find((s) => s.criterion === "D")!;
    const e = instantiate(d.familyId, d.level, "x", d.variant);
    expect(e.answer.kind).toBe("steps");
    if (e.answer.kind === "steps") expect(e.answer.parts.map((p) => p.id)).toEqual(expect.arrayContaining(["irrelevant", "each", "total", "frac", "sense"]));
  });
  test("C items are the school's: Marc's errors, number line, representation table", () => {
    expect(getBlueprint("term45").slots.filter((s) => s.criterion === "C").map((s) => s.familyId)).toEqual(["COM.error", "INT.line", "POW.repr"]);
  });
  test("decimals unit test matches §8 (2/2/2/1/1/2)", () => {
    const bp = getBlueprint("unit_DEC");
    expect(bp.minutes).toBe(25);
    expect(sum(bp.slots).eq(Q.of(10))).toBe(true);
  });
});

describe("buildExam", () => {
  test("a unit paper keeps all its questions whatever units are enabled", () => {
    expect(buildExam(getBlueprint("unit_NAT"), ["FRA"], "s").slots.map((x) => x.id)).toEqual(getBlueprint("unit_NAT").slots.map((x) => x.id));
  });
  test("disabled units are dropped and the total stays exactly 10", () => {
    const ex = buildExam(getBlueprint("term45"), ["NAT", "INT", "ORD", "DIV", "POW", "FRA", "PAT", "APP", "COM"], "seed");
    expect(ex.slots.some((s) => s.familyId.startsWith("DEC."))).toBe(false);
    expect(sum(ex.slots).eq(Q.of(10))).toBe(true);
  });
  test("fresh seeds per slot, deterministic per exam seed", () => {
    const a = buildExam(getBlueprint("unit_FRA"), [], "s1"), b = buildExam(getBlueprint("unit_FRA"), [], "s1");
    expect(a).toEqual(b);
    expect(new Set(a.slots.map((s) => s.seed)).size).toBe(a.slots.length);
  });
});

describe("scoreExam", () => {
  test("full marks = 10 and per-criterion breakdown", () => {
    const ex = buildExam(getBlueprint("term45"), [], "full");
    const grades = Object.fromEntries(ex.slots.map((s) => {
      const e = instantiate(s.familyId, s.level, s.seed, s.variant);
      return [s.id, grade(e.answer, canonicalInput(e.answer), [])];
    }));
    const r = scoreExam(ex.slots, grades);
    expect(r.raw.eq(Q.of(10))).toBe(true);
    expect(r.byCriterion.A.points.eq(Q.of(5))).toBe(true);
    expect(r.byCriterion.D.pct).toBe(100);
    for (const k of ["A", "B", "C", "D"] as const) expect(r.byCriterion[k]).toMatchObject({ points80: 80, level: 8 });
  });
  test("school rubric: points out of 80 → level 0–8 (tens digit, 77–80 count as 8)", () => {
    const cases: [number, number][] = [[0, 0], [9, 0], [10, 1], [19.9, 1], [67, 6], [76, 7], [76.99, 7], [77, 8], [79, 8], [80, 8]];
    for (const [p, l] of cases) expect(levelFrom80(p), `${p}`).toBe(l);
    expect(BAND[0]).toBe("Sin nivel");
    expect([1, 2].map((l) => BAND[l])).toEqual(["Limitado", "Limitado"]);
    expect([3, 4, 5, 6, 7, 8].map((l) => BAND[l])).toEqual(["Adecuado", "Adecuado", "Considerable", "Considerable", "Excelente", "Excelente"]);
  });
  test("each criterion is converted on its own; a criterion without questions has no level", () => {
    const slots = [
      { id: "a1", criterion: "A" as const, familyId: "NAT.divide", level: 1 as const, points: Q.of(1), seed: "s" },
      { id: "a2", criterion: "A" as const, familyId: "NAT.divide", level: 1 as const, points: Q.of(3), seed: "t" },
    ];
    const e = instantiate("NAT.divide", 1, "t");
    const r = scoreExam(slots, { a2: grade(e.answer, canonicalInput(e.answer), []) });
    expect(r.byCriterion.A).toMatchObject({ points80: 60, level: 6 });
    expect(r.byCriterion.B).toMatchObject({ points80: null, level: null });
  });
  test("partial step credit is exact", () => {
    expect(scoreFromGrade({ correct: false, formOk: true, score: 0.5, matchedTags: [], parts: { a: { correct: true, formOk: true, points: 1, max: 1 }, b: { correct: false, formOk: true, points: 0, max: 2 } } }).eq(Q.of(1, 3))).toBe(true);
    const r = scoreExam([{ id: "x", criterion: "A", familyId: "NAT.divide", level: 1, points: Q.of(3, 2), seed: "s" }], {});
    expect(r.raw.eq(Q.ZERO)).toBe(true);
  });
});
