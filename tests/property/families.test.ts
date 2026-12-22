import { describe, expect, test } from "vitest";
import "@/engine/families";
import { families, instantiate, toPublic } from "@/engine/registry";
import { grade, canonicalInput } from "@/engine/grading";
import { Q } from "@/math/rational";
import { parsePolyN } from "@/math/expr";
import { toMathML, type MathNode } from "@/ui/math/ast";
import { SKILLS } from "@/curriculum/skills";
import { hintLadder, maskableValues } from "@/engine/hints";
import type { AnswerSpec, ExercisePrivate, SimpleSpec } from "@/engine/types";

const SEEDS = Number(process.env.SEEDS ?? 1000);

/** Independent evaluation of a plain arithmetic check expression ("(3/4)+(1/6)"). */
function evalCheck(expr: string): Q {
  const r = parsePolyN(expr.replace(/[÷:]/g, "/").replace(/[×·]/g, "*"), 0, 100_000);
  if (!r.ok) throw new Error(`bad check expr ${expr}: ${r.reason}`);
  return r.coeffs[0]!;
}

function numberSpecs(a: AnswerSpec): [string | undefined, SimpleSpec][] {
  return a.kind === "steps" ? a.parts.map((p) => [p.id, p.spec]) : [[undefined, a]];
}

function maxAbsInMath(n: MathNode): number {
  switch (n.t) {
    case "num": { const x = Number(n.v.replace("−", "-").replace(",", ".")); return Number.isFinite(x) ? Math.abs(x) : 0; }
    case "frac": return Math.max(maxAbsInMath(n.n), maxAbsInMath(n.d));
    case "pow": return Math.max(maxAbsInMath(n.b), maxAbsInMath(n.e));
    case "sqrt": case "paren": return maxAbsInMath(n.x);
    case "row": return Math.max(0, ...n.xs.map(maxAbsInMath));
    default: return 0;
  }
}

function checkInstance(e: ExercisePrivate) {
  const ctx = `${e.templateId} L${e.difficulty} seed=${e.seed}`;
  // the canonical correct input is graded correct
  const g = grade(e.answer, canonicalInput(e.answer), e.errorSignatures);
  expect(g.correct, `${ctx} canonical answer not accepted ${JSON.stringify(e.answer)}`).toBe(true);
  // independent check expressions
  const checks = (e.params.check ?? {}) as Record<string, string>;
  for (const [pid, spec] of numberSpecs(e.answer)) {
    if (spec.kind !== "number") continue;
    const key = pid ?? "answer";
    const expr = checks[key];
    expect(expr, `${ctx} missing independent check for ${key}`).toBeTypeOf("string");
    expect(evalCheck(expr!).eq(Q.fromJSON(spec.value)), `${ctx} check ${key}: ${expr} ≠ ${Q.fromJSON(spec.value)}`).toBe(true);
    // misconception candidates never equal the right answer
    for (const s of e.errorSignatures.filter((s) => s.partId === pid)) {
      const c = s.candidate as { numerator?: string };
      if (c && typeof c.numerator === "string") expect(Q.fromJSON(c as never).eq(Q.fromJSON(spec.value)), `${ctx} signature ${s.tag} equals answer`).toBe(false);
    }
  }
  // choices: unique ids & texts, correct among them, at least 2
  const choiceLists = [e.choices, ...(e.parts ?? []).map((p) => p.choices)].filter(Boolean) as { id: string; text: string }[][];
  for (const cs of choiceLists) {
    expect(cs.length, ctx).toBeGreaterThanOrEqual(2);
    expect(new Set(cs.map((c) => c.id)).size, `${ctx} dup choice ids`).toBe(cs.length);
    expect(new Set(cs.map((c) => c.text)).size, `${ctx} dup choice texts ${JSON.stringify(cs)}`).toBe(cs.length);
  }
  for (const [, spec] of numberSpecs(e.answer)) {
    if (spec.kind === "choice") {
      const all = [e.choices, ...(e.parts ?? []).map((p) => p.choices)].flat().filter(Boolean).map((c) => c!.id);
      for (const id of spec.choiceIds) expect(all, `${ctx} answer choice missing`).toContain(id);
    }
  }
  // readable prompt and renderable math with bounded numbers
  expect(e.prompt.length, ctx).toBeGreaterThan(0);
  expect(e.prompt.length, ctx).toBeLessThanOrEqual(400);
  expect(e.prompt, `${ctx} float artefact`).not.toMatch(/\d\.\d{5,}|NaN|undefined|Infinity|\[object/);
  if (e.math) {
    const node = JSON.parse(e.math) as MathNode;
    expect(() => toMathML(node)).not.toThrow();
    expect(maxAbsInMath(node), `${ctx} number too large`).toBeLessThanOrEqual(1_000_000);
  }
  expect(e.workedSolution.length, `${ctx} no worked solution`).toBeGreaterThan(0);
  expect(e.hints.length, `${ctx} no hint`).toBeGreaterThan(0);
  // hint ladder: never reveals the result; the public count matches
  const ladder = hintLadder(e);
  expect(toPublic(e).hintCount, `${ctx} hintCount`).toBe(ladder.length);
  const steps = ladder.filter((x) => x.kind === "step");
  if (steps.length) expect(maskableValues(e), `${ctx} step rungs on a non-numeric answer`).not.toBeNull();
  const res = e.workedSolution.find((l) => l.startsWith("Resultado: "))?.slice(11).trim();
  if (steps.length) {
    const pieces = [...(res ? [res, ...res.split(" = ").map((x) => x.trim())] : []), ...maskableValues(e)!];
    for (const r of steps) {
      const calc = r.text.split(" → ")[0]!.trim();
      for (const piece of pieces) {
        expect(calc === piece || calc.endsWith(`= ${piece}`) || calc.endsWith(`≈ ${piece}`), `${ctx} rung reveals result: ${r.text}`).toBe(false);
      }
    }
  }
}

describe("generator families", () => {
  test("every skill has at least one family", () => {
    const covered = new Set(families().flatMap((f) => f.skillIds));
    const missing = SKILLS.filter((s) => !covered.has(s.id)).map((s) => s.id);
    expect(missing).toEqual([]);
  });

  for (const fam of families()) {
    for (const level of fam.levels) {
      for (const variant of fam.variants) {
        test(`${fam.id} L${level} ${variant}: ${SEEDS} seeds`, () => {
          const fps = new Set<string>();
          for (let i = 0; i < SEEDS; i++) {
            const e = instantiate(fam.id, level, `s${i}`, variant);
            checkInstance(e);
            fps.add(e.fingerprint);
          }
          // no systematic duplicates
          expect(fps.size, `${fam.id} L${level} ${variant} only ${fps.size} distinct`).toBeGreaterThanOrEqual(Math.min(SEEDS / 4, fam.minDistinct ?? 20));
          // reproducible
          expect(instantiate(fam.id, level, "repro", variant)).toEqual(instantiate(fam.id, level, "repro", variant));
          // public payload never leaks private fields
          const pub = JSON.stringify(toPublic(instantiate(fam.id, level, "leak", variant)));
          for (const k of ["answer", "seed", "hints", "workedSolution", "errorSignatures", "params", "fingerprint", "check"]) expect(pub).not.toContain(`"${k}"`);
        });
      }
    }
  }
});
