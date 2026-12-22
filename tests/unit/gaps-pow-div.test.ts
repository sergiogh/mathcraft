import { describe, expect, test } from "vitest";
import "@/engine/families";
import { getFamily } from "@/engine/registry";
import { grade } from "@/engine/grading";
import { diagnose, feedbackFor } from "@/engine/diagnose";
import type { Difficulty } from "@/engine/types";

function ex(id: string, params: Record<string, unknown>, level: Difficulty = 2, variant = "standard") {
  const f = getFamily(id);
  if (!f?.build) throw new Error(`no family ${id}`);
  const g = f.build(params, level, variant);
  const answer = g.answer ?? { kind: "steps" as const, parts: g.parts!.map((p) => ({ id: p.id, spec: p.spec, points: p.points, carry: p.carry })) };
  return { g, check: (input: unknown) => grade(answer, input, g.errorSignatures) };
}
const txt = (text: string) => ({ text });
const parts = (o: Record<string, unknown>) => ({ parts: o });
const partChoice = (g: ReturnType<typeof ex>["g"], part: string, text: string) => ({ ids: [g.parts!.find((p) => p.id === part)!.choices!.find((c) => c.text === text)!.id] });

describe("gaps POW", () => {
  test("POW.repr table", () => {
    const e = ex("POW.repr", { a1: 3, e1: 4, a2: 2, e2: 5, a3: 5, e3: 3 }, 1, "table");
    const ok = { r1e: txt("4"), r1v: txt("81"), r2f: txt("5"), r2v: txt("32"), r3e: txt("3") };
    expect(e.check(parts(ok)).correct).toBe(true);
    const bad = e.check(parts({ ...ok, r1v: txt("12"), r2v: txt("10") }));
    expect(bad.correct).toBe(false);
    expect(bad.matchedTags).toContain("CON_POWER_MULT");
    expect(e.g.workedSolution.at(-1)).toMatch(/^Resultado: /);
  });
  test("POW.samebase negative base", () => {
    const e = ex("POW.samebase", { a: 2, x: 4, y: 3, z: 0, kind: "product", neg: true }, 1, "negbase");
    expect(e.check(parts({ exp: txt("7"), value: txt("−128") })).correct).toBe(true);
    expect(e.check(parts({ exp: txt("12"), value: txt("−128") })).matchedTags).toContain("CON_POWER_MULT");
    expect(e.check(parts({ exp: txt("7"), value: txt("128") })).matchedTags).toContain("CON_SIGN");
    const q = ex("POW.samebase", { a: 2, x: 6, y: 2, z: 0, kind: "quotient", neg: true }, 2, "negbase");
    expect(q.check(parts({ exp: txt("4"), value: txt("16") })).correct).toBe(true);
    expect(q.check(parts({ exp: txt("8"), value: txt("256") })).matchedTags).toContain("CON_POWER_QUOTIENT");
  });
  test("POW.sign compare", () => {
    const e = ex("POW.sign", { a: 3, e: 2, combo: false }, 1, "compare");
    const yes = partChoice(e.g, "same", "Sí"), no = partChoice(e.g, "same", "No");
    expect(e.check(parts({ inside: txt("9"), outside: txt("−9"), same: no })).correct).toBe(true);
    expect(e.check(parts({ inside: txt("9"), outside: txt("9"), same: yes })).matchedTags).toContain("CON_SIGN");
    const odd = ex("POW.sign", { a: 2, e: 3, combo: false }, 1, "compare");
    expect(odd.check(parts({ inside: txt("−8"), outside: txt("−8"), same: partChoice(odd.g, "same", "Sí") })).correct).toBe(true);
  });
});

describe("gaps DIV", () => {
  test("DIV.factor demands powers", () => {
    const e = ex("DIV.factor", { n: 60 });
    expect(e.check(txt("2² · 3 · 5")).correct).toBe(true);
    expect(e.check(txt("5 · 3 · 2^2")).correct).toBe(true);
    const rep = e.check(txt("2 · 2 · 3 · 5"));
    expect(rep.correct).toBe(false);
    expect(rep.formOk).toBe(false);
    expect(rep.message).toBe("powers");
    expect(feedbackFor(rep, diagnose(rep)).praise).toBe("¡Valor correcto! Escríbelo con potencias: 2² en lugar de 2 · 2.");
    expect(e.check(txt("2 · 3 · 5")).correct).toBe(false);
    expect(e.check(txt("2 · 3 · 5")).formOk).toBe(true);
  });
  test("DIV.rules justify", () => {
    const e = ex("DIV.rules", { n: 1234, d: 3 }, 2, "justify");
    const ok = { divisible: partChoice(e.g, "divisible", "No"), rule: partChoice(e.g, "rule", "La suma de sus cifras es múltiplo de 3") };
    expect(e.check(parts(ok)).correct).toBe(true);
    expect(e.check(parts({ ...ok, rule: partChoice(e.g, "rule", "Su última cifra es múltiplo de 3") })).correct).toBe(false);
    expect(e.g.workedSolution.join("\n")).toContain("Ojo: la regla del 3 se fija en la suma de las cifras, no en la última cifra");
  });
  test("DIV.choose cyclists (m.c.m.) and rope (m.c.d.)", () => {
    const c = ex("DIV.choose", { a: 12, b: 18 }, 2, "cyclists");
    expect(c.g.prompt).toContain("ciclistas");
    expect(c.check(parts({ strategy: partChoice(c.g, "strategy", "m.c.m."), result: txt("36") })).correct).toBe(true);
    expect(c.check(parts({ strategy: partChoice(c.g, "strategy", "m.c.d."), result: txt("6") })).matchedTags).toContain("CON_GCD_LCM_SWAP");
    const r = ex("DIV.choose", { a: 12, b: 18 }, 2, "rope");
    expect(r.check(parts({ strategy: partChoice(r.g, "strategy", "m.c.d."), result: txt("6") })).correct).toBe(true);
    expect(r.check(parts({ strategy: partChoice(r.g, "strategy", "m.c.d."), result: txt("36") })).matchedTags).toContain("CON_GCD_LCM_SWAP");
  });
});
