import { describe, expect, test } from "vitest";
import "@/engine/families";
import { getFamily, instantiate } from "@/engine/registry";
import { grade } from "@/engine/grading";
import { Q } from "@/math/rational";
import type { Difficulty } from "@/engine/types";

function ex(id: string, params: Record<string, unknown>, level: Difficulty = 2, variant = "standard") {
  const g = getFamily(id)!.build!(params, level, variant);
  const answer = g.answer ?? { kind: "steps" as const, parts: g.parts!.map((p) => ({ id: p.id, spec: p.spec, points: p.points, carry: p.carry })) };
  return { g, check: (input: unknown) => grade(answer, input, g.errorSignatures) };
}
const txt = (text: string) => ({ text });
const ids = (...xs: string[]) => ({ ids: xs });
const chId = (g: ReturnType<typeof ex>["g"], part: string, startsWith: string) => g.parts!.find((p) => p.id === part)!.choices!.find((c) => c.text.startsWith(startsWith))!.id;

describe("gaps: integers, patterns, problems", () => {
  test("INT.line orders on the number line, explains, and flags ordering by absolute value", () => {
    const e = ex("INT.line", { xs: [-3, 5, -7, 0] }, 1, "place");
    expect(e.g.parts!.map((p) => p.id)).toEqual(["order", "min", "why"]);
    const itemOf = (text: string) => e.g.parts![0]!.items!.find((i) => i.text === text)!.id;
    const good = ["−7", "−3", "0", "5"].map(itemOf);
    const why = chId(e.g, "why", "−7 está más a la izquierda que −3, así que −7 < −3");
    expect(e.check({ parts: { order: ids(...good), min: txt("-7"), why: ids(why) } }).correct).toBe(true);
    const byAbs = ["0", "−3", "5", "−7"].map(itemOf);
    expect(e.check({ parts: { order: ids(...byAbs), min: txt("0"), why: ids(chId(e.g, "why", "−7 tiene un número mayor")) } }).matchedTags).toContain("CON_SIGN");
    expect(e.g.workedSolution.at(-1)).toBe("Resultado: −7 < −3 < 0 < 5");
  });

  test("INT.sub / INT.div keep the pupil's real exam slips as signatures", () => {
    const sub = ex("INT.sub", { xs: [-8, 5, -3], ops: ["+", "-"] }, 3);
    expect(sub.check(txt("6")).matchedTags).toContain("CON_SIGN");
    expect(sub.g.workedSolution).toEqual(["−8 + 5 = −3", "−3 − (−3) = −3 + 3 → restar un negativo es sumar su opuesto", "−3 + 3 = 0", "Resultado: 0"]);
    const div = ex("INT.div", { a: -4, b: 3, d: -6, qt: 0 }, 2, "muldiv");
    expect(div.check(txt("72")).matchedTags).toContain("READ_WRONG_OPERATION");
    expect(div.g.workedSolution.at(-1)).toBe("Resultado: 2");
  });

  test("PAT.alt: table, rule for even and odd, predictions, pairs and justification", () => {
    const e = ex("PAT.alt", { odd: 7, even: 8 }, 2, "alternating");
    expect(e.g.visual).toMatchObject({ kind: "table" });
    const good = {
      r3: txt("2"), r4: txt("-2"), r5: txt("3"), r6: txt("-3"),
      ruleEven: ids(chId(e.g, "ruleEven", "−(cantidad : 2)")), ruleOdd: ids(chId(e.g, "ruleOdd", "(cantidad + 1) : 2")),
      predOdd: txt("4"), predEven: txt("-4"), pairs: txt("4"), why: ids(chId(e.g, "why", "La cantidad es par: hay 4 parejas")),
    };
    expect(e.check({ parts: good }).correct).toBe(true);
    expect(e.check({ parts: { ...good, predEven: txt("4") } }).matchedTags).toContain("CON_SIGN");
    expect(e.g.workedSolution.some((l) => l.startsWith("Resultado: "))).toBe(true);
  });

  test("PAT.possible square: 50 baldosas is impossible (7² = 49, 8² = 64); 49 is figure 7", () => {
    const no = ex("PAT.possible", { n: 7, possible: false, off: 1 }, 2, "square");
    expect(no.g.prompt).toContain("50 baldosas");
    expect(no.check({ parts: { possible: ids("no"), fig: txt("7"), lo: txt("49"), hi: txt("64") } }).correct).toBe(true);
    expect(no.g.workedSolution.join("\n")).toContain("49 < 50 < 64");
    const yes = ex("PAT.possible", { n: 7, possible: true, off: 1 }, 2, "square");
    expect(yes.check({ parts: { possible: ids("yes"), fig: txt("7"), lo: txt("49"), hi: txt("64") } }).correct).toBe(true);
  });

  test("PAT.quadratic inverse: which figure has 144 baldosas? 12, via the square root", () => {
    const e = ex("PAT.quadratic", { n: 12 }, 1, "square");
    expect(e.g.prompt).toContain("144");
    expect(e.check(txt("12")).correct).toBe(true);
    expect(e.g.workedSolution[0]).toContain("√144 = 12");
  });

  test("APP.data museum: fraction of the total, sense check, wrong divisor", () => {
    const e = ex("APP.data", { s: 24, ticket: "5", k: 4, h: 3, place: 0 }, 2, "museum");
    const sense = e.g.parts!.find((p) => p.id === "sense")!.choices!.find((c) => c.text === "Sí: 24 · 9 € = 216 €, que es 24 · 5 € + 96 €")!.id;
    const full = { data: ids("students", "ticket", "bus"), bus: txt("4"), each: txt("9"), total: txt("216"), frac: txt("4/9"), verify: txt("216"), sense: ids(sense) };
    expect(e.check({ parts: full }).correct).toBe(true);
    expect(e.check({ parts: { ...full, frac: txt("96/216") } }).correct).toBe(false);
    expect(e.check({ parts: { ...full, bus: txt("19,2") } }).matchedTags).toContain("READ_WRONG_DATA");
    expect(e.check({ parts: { ...full, frac: txt("96/120") } }).matchedTags).toContain("READ_WRONG_DATA");
    const l3 = ex("APP.data", { s: 24, ticket: "5", k: 4, h: 3, place: 0 }, 3, "museum");
    expect(l3.g.parts![0]!.id).toBe("irrelevant");
  });

  test("APP.tripfull: per-person bus, fraction, sense; APP.trip keeps the exam's five parts", () => {
    const p = { s: 24, price: "5", busPer: "4", h: 4 };
    const e = ex("APP.tripfull", p, 2);
    const sense = e.g.parts!.find((x) => x.id === "sense")!.choices!.find((c) => c.text.startsWith("Sí: 24 · 9 €"))!.id;
    const irr = e.g.parts![0]!.choices!.find((c) => c.text === "4 horas")!.id;
    const good = { irrelevant: ids(irr), activity: txt("120"), bus: txt("4"), each: txt("9"), total: txt("216"), frac: txt("4/9"), verify: txt("216"), sense: ids(sense) };
    expect(e.check({ parts: good }).correct).toBe(true);
    expect(e.check({ parts: { ...good, bus: txt("19,2") } }).matchedTags).toContain("READ_WRONG_DATA");
    expect(instantiate("APP.trip", 2, "x").answer).toMatchObject({ kind: "steps" });
    expect(ex("APP.trip", p, 2).g.parts!.map((x) => x.points)).toEqual([2, 4, 4, 5, 5]);
    expect(Q.of(4, 9).toString()).toBeTypeOf("string");
  });
});
