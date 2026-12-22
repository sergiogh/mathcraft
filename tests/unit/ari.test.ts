import { describe, expect, test } from "vitest";
import "@/engine/families";
import { families, instantiate } from "@/engine/registry";
import { grade, canonicalInput } from "@/engine/grading";
import { Q } from "@/math/rational";
import { toPlain, type MathNode } from "@/ui/math/ast";
import { ARI_SKILLS, ARI_TARGET_SECONDS } from "@/curriculum/arithmetic";
import { SKILLS, UNIT_BY_ID } from "@/curriculum/skills";
import type { ExercisePrivate } from "@/engine/types";

const ariFamilies = () => families().filter((f) => f.id.startsWith("ARI."));
const N = 200;
const val = (e: ExercisePrivate) => (e.answer.kind === "number" ? Q.fromJSON(e.answer.value) : null);
const each = (fn: (e: ExercisePrivate, fam: string, level: number, variant: string) => void) => {
  for (const f of ariFamilies()) for (const l of f.levels) for (const v of f.variants) for (let i = 0; i < N; i++) fn(instantiate(f.id, l, `t${i}`, v), f.id, l, v);
};
const nums = (e: ExercisePrivate) => (e.math ? toPlain(JSON.parse(e.math) as MathNode) : "");

describe("ARI catalogue", () => {
  test("unit exists, every skill has a family and a target time", () => {
    expect(UNIT_BY_ID.get("ARI")!.name).toBe("Cálculo rápido");
    const skills = SKILLS.filter((s) => s.unit === "ARI").map((s) => s.id);
    expect(skills.length).toBe(10);
    expect([...skills].sort()).toEqual([...ARI_SKILLS].sort());
    for (const id of skills) {
      expect(ARI_TARGET_SECONDS[id], id).toBeGreaterThan(0);
      expect(SKILLS.find((s) => s.id === id)!.prerequisites).toEqual([]);
      expect(ariFamilies().some((f) => f.skillIds.includes(id)), id).toBe(true);
    }
  });
  test("target seconds follow the brief", () => {
    expect(ARI_TARGET_SECONDS).toMatchObject({ "ARI.tables": 3, "ARI.div": 5, "ARI.mul21": 8, "ARI.scale": 4, "ARI.double": 4, "ARI.tricks": 6, "ARI.squares": 4, "ARI.signs": 4, "ARI.addsub": 6, "ARI.mixed": 6 });
  });
});

describe("ARI generators", () => {
  test("canonical answer is correct and slips match their tag, never the answer", () => {
    each((e) => {
      expect(grade(e.answer, canonicalInput(e.answer), e.errorSignatures).correct, `${e.templateId} ${e.seed}`).toBe(true);
      expect(e.errorSignatures.length, `${e.templateId} ${e.seed} has no planted slip`).toBeGreaterThan(0);
      for (const s of e.errorSignatures) {
        const g = grade(e.answer, { text: Q.fromJSON(s.candidate as never).toString() }, e.errorSignatures);
        expect(g.correct).toBe(false);
        expect((g as unknown as { matchedTags?: string[] }).matchedTags ?? [], `${e.templateId} ${e.seed} ${s.tag}`).toContain(s.tag);
      }
    });
  });
  test("school notation, short prompts, integer answers except decimals", () => {
    each((e) => {
      expect(e.prompt.length).toBeLessThanOrEqual(40);
      expect(e.prompt + nums(e)).not.toMatch(/[×÷]/);
      expect(e.workedSolution.at(-1)).toMatch(/^Resultado: /);
    });
  });
  test("ranges per level", () => {
    for (const l of [1, 2, 3] as const) {
      for (let i = 0; i < N; i++) {
        const t = instantiate("ARI.tables", l, `r${i}`, "product");
        const { a, b } = t.params as { a: number; b: number };
        expect(Math.max(a, b)).toBeLessThanOrEqual(l === 1 ? 9 : 12);
        expect(Math.min(a, b)).toBeGreaterThanOrEqual(2);
        const mu = instantiate("ARI.mul21", l, `r${i}`, "digit-last").params as { a: number; b: number };
        expect(mu.b).toBeLessThanOrEqual(9);
        expect(mu.a).toBeGreaterThanOrEqual(l === 3 ? 101 : 12);
        expect(mu.a).toBeLessThanOrEqual(l === 1 ? 49 : l === 2 ? 99 : 499);
        const dv = instantiate("ARI.div", l, `r${i}`, "quotient").params as { d: number; qt: number };
        expect(dv.d).toBeLessThanOrEqual(9);
        expect(dv.d * dv.qt).toBeLessThanOrEqual(l === 1 ? 99 : l === 2 ? 999 : 2700);
        const sq = instantiate("ARI.squares", l, `r${i}`, "square").params as { n: number };
        expect(sq.n).toBeLessThanOrEqual(l === 1 ? 10 : l === 2 ? 12 : 15);
      }
    }
  });
  test("specific slips are planted", () => {
    const tags = (id: string, variant: string, level: 1 | 2 | 3 = 2) => new Set(Array.from({ length: 80 }, (_, i) => instantiate(id, level, `p${i}`, variant)).flatMap((e) => e.errorSignatures.map((s) => s.tag)));
    expect(tags("ARI.tables", "product").has("CAL_ARITHMETIC")).toBe(true);
    expect(tags("ARI.scale", "mul").has("CON_DEC_SCALE")).toBe(true);
    expect(tags("ARI.signs", "mul").has("CON_SIGN")).toBe(true);
    expect(tags("ARI.mixed", "mul").has("CON_PRECEDENCE")).toBe(true);
    // 27 · 3 = 71 style slip: a lost carry is offered for mul21
    const cands = Array.from({ length: 200 }, (_, i) => instantiate("ARI.mul21", 1, `q${i}`, "digit-last")).filter((e) => (e.params as { a: number; b: number }).a === 27 && (e.params as { b: number }).b === 3);
    for (const e of cands) expect(e.errorSignatures.some((s) => Q.fromJSON(s.candidate as never).eq(Q.of(61)))).toBe(true);
  });
  test("decimal scale and halves land on the right values", () => {
    const e = instantiate("ARI.double", 2, "h", "half");
    const a = (e.params as { a: number }).a;
    expect(val(e)!.eq(Q.of(a, 2))).toBe(true);
    for (let i = 0; i < 100; i++) {
      const s = instantiate("ARI.scale", 3, `s${i}`, "mul");
      const { a: x, s: sc, k } = s.params as { a: number; s: number; k: number };
      expect(val(s)!.eq(Q.of(x * 10 ** k, 10 ** sc))).toBe(true);
    }
  });
});
