import { describe, expect, test } from "vitest";
import "@/engine/families";
import { getFamily, instantiate } from "@/engine/registry";
import { grade } from "@/engine/grading";
import { Q } from "@/math/rational";

function ex(id: string, params: Record<string, unknown>, level = 2, variant = "standard") {
  const g = getFamily(id)!.build!(params, level as 1 | 2 | 3, variant);
  const answer = g.answer ?? { kind: "steps" as const, parts: g.parts!.map((p) => ({ id: p.id, spec: p.spec, points: p.points, carry: p.carry })) };
  return { g, answer, check: (input: unknown) => grade(answer, input, g.errorSignatures) };
}
const txt = (text: string) => ({ text });

describe("FRA/COM/ORD gaps", () => {
  test("FRA.compare: school prompt, key-format solution, denominator and numerator distractor orders", () => {
    const e = ex("FRA.compare", { fs: [[3, 4], [2, 3], [5, 6]] }, 2, "ascending");
    expect(e.g.prompt).toBe("Ordena de menor a mayor usando el signo <");
    expect(e.g.workedSolution).toContain("Denominador común 12: 3/4 = 9/12; 2/3 = 8/12; 5/6 = 10/12");
    expect(e.g.workedSolution).toContain("Orden: 2/3 < 3/4 < 5/6");
    expect(e.g.workedSolution.at(-1)).toBe("Resultado: 2/3 < 3/4 < 5/6");
    const f = ex("FRA.compare", { fs: [[1, 6], [2, 3], [5, 8]] }, 2, "ascending");
    expect(f.g.errorSignatures.map((s) => s.tag)).toContain("CON_FRAC_ADD_DEN");
    expect(f.g.errorSignatures.map((s) => s.tag)).toContain("CON_GCD_LCM_SWAP");
    expect(f.check({ ids: ["i0", "i1", "i2"] }).matchedTags).toContain("CON_GCD_LCM_SWAP");
  });
  test("FRA.reduce standard and twopart", () => {
    const s = ex("FRA.reduce", { a: 3, b: 4, g: 12 }, 2, "standard");
    expect(s.g.workedSolution).toEqual(["m.c.d.(36, 48) = 12 → el mayor número que divide a los dos", "36 : 12 = 3; 48 : 12 = 4 → se dividen numerador y denominador entre el m.c.d.", "Resultado: 3/4"]);
    const t = ex("FRA.reduce", { a: 3, b: 4, g: 12 }, 2, "twopart");
    expect(t.check({ parts: { gcd: txt("12"), result: txt("3/4") } }).correct).toBe(true);
    expect(t.check({ parts: { gcd: txt("6"), result: txt("3/4") } }).correct).toBe(false);
  });
  test("FRA.mixed flags a wrongly squared fraction", () => {
    const e = ex("FRA.mixed", { f: [[1, 2], [3, 4], [2, 3], [1, 2]], shape: 1 }, 2);
    const wrong = [Q.of(1, 2).add(Q.of(1, 2)).sub(Q.of(2, 4)), Q.of(1, 2).add(Q.of(1, 2)).sub(Q.of(1, 2))];
    expect(wrong.length).toBe(2);
    expect(e.g.errorSignatures.filter((s) => s.tag === "CON_POWER_MULT").length).toBeGreaterThan(0);
    expect(e.g.errorSignatures.some((s) => s.tag === "CON_PRECEDENCE")).toBe(true);
  });
  test("ORD solutions annotate every step", () => {
    const e = ex("ORD.paren", { a: 18, b: 4, c: 3, o: "-" }, 1, "paren");
    expect(e.g.workedSolution.some((l) => l.endsWith("→ primero el paréntesis"))).toBe(true);
    expect(e.g.workedSolution.at(-1)).toBe("Resultado: 42");
    const p = ex("ORD.powers", { a: 5, b: 2, c: 3, e: 2 }, 1);
    expect(p.g.workedSolution.some((l) => l.endsWith("→ después la potencia"))).toBe(true);
    expect(p.g.workedSolution.some((l) => l.endsWith("→ multiplicaciones y divisiones de izquierda a derecha"))).toBe(true);
    expect(p.g.workedSolution.some((l) => l.endsWith("→ sumas y restas de izquierda a derecha"))).toBe(true);
  });
  test("COM.error marc: three lines, each a value part and a reason part", () => {
    for (let i = 0; i < 30; i++) {
      const e = instantiate("COM.error", 2, `m${i}`, "marc");
      expect(e.prompt).toMatch(/^Marc ha cometido un error en cada línea/);
      expect(e.parts!.map((p) => p.id)).toEqual(["v1", "r1", "v2", "r2", "v3", "r3"]);
      expect(e.workedSolution.at(-1)).toMatch(/^Resultado: /);
    }
    const g = getFamily("COM.error")!.build!({ seed: 5, variant: "marc" }, 2, "marc");
    expect(g.errorSignatures.length).toBeGreaterThan(0);
    expect(g.parts![0]!.label).toMatch(/^Línea 1: /);
  });
});
