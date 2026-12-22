import { describe, expect, test } from "vitest";
import "@/engine/families";
import { getFamily } from "@/engine/registry";
import { grade } from "@/engine/grading";
import { Q } from "@/math/rational";
import type { Difficulty } from "@/engine/types";

const J = (s: string) => Q.parseDecimal(s).toJSON();

function ex(id: string, params: Record<string, unknown>, level: Difficulty = 2, variant = "standard") {
  const f = getFamily(id);
  if (!f?.build) throw new Error(`no family ${id}`);
  const g = f.build(params, level, variant);
  const answer = g.answer ?? { kind: "steps" as const, parts: g.parts!.map((p) => ({ id: p.id, spec: p.spec, points: p.points, carry: p.carry })) };
  return { g, answer, check: (input: unknown) => grade(answer, input, g.errorSignatures) };
}
const txt = (text: string) => ({ text });
const ids = (...xs: string[]) => ({ ids: xs });
const choiceId = (g: ReturnType<typeof ex>["g"], text: string) => g.choices!.find((c) => c.text === text)!.id;

describe("§4.1 fixtures", () => {
  test("NAT", () => {
    expect(ex("NAT.tables", { a: 7, b: 8 }, 1, "product").check(txt("56")).correct).toBe(true);
    expect(ex("NAT.mental", { a: 98, b: 37 }, 2, "add").check(txt("135")).correct).toBe(true);
    expect(ex("NAT.divide", { d: 15, qt: 49 }).check(txt("49")).correct).toBe(true);
    expect(ex("NAT.remainder", { d: 12, qt: 36, rem: 5 }).check({ quotient: "36", remainder: "5" }).correct).toBe(true);
  });
  test("INT", () => {
    expect(ex("INT.order", { xs: [-7, 3, -2, 0] }, 1, "ascending").check(ids("i0", "i2", "i3", "i1")).correct).toBe(true);
    const add = ex("INT.add", { xs: [-9, 4] }, 1);
    expect(add.check(txt("−5")).correct).toBe(true);
    expect(add.check(txt("5")).matchedTags).toContain("CON_SIGN");
    expect(ex("INT.sub", { xs: [-8, 5, -3], ops: ["+", "-"] }, 3).check(txt("0")).correct).toBe(true);
    expect(ex("INT.div", { a: -4, b: 3, d: -6, qt: 0 }, 2, "muldiv").check(txt("2")).correct).toBe(true);
  });
  test("ORD", () => {
    expect(ex("ORD.paren", { a: 18, b: 4, c: 3, o: "-" }, 1, "noparen").check(txt("6")).correct).toBe(true);
    expect(ex("ORD.paren", { a: 18, b: 4, c: 3, o: "-" }, 1, "paren").check(txt("42")).correct).toBe(true);
    const chain = ex("ORD.chain", { b: 6, x: 4, c: 2, extra: 0 }, 1, "divmul");
    expect(chain.check(txt("8")).correct).toBe(true);
    expect(chain.check(txt("2")).matchedTags).toContain("CON_PRECEDENCE");
  });
  test("DIV", () => {
    expect(ex("DIV.factor", { n: 72 }).check(txt("2³ × 3²")).correct).toBe(true);
    expect(ex("DIV.gcd2", { xs: [48, 72] }).check(txt("24")).correct).toBe(true);
    expect(ex("DIV.lcm2", { xs: [48, 72] }).check(txt("144")).correct).toBe(true);
    expect(ex("DIV.lcm3", { xs: [4, 6, 9] }).check(txt("36")).correct).toBe(true);
  });
  test("POW", () => {
    expect(ex("POW.repeated", { a: 5, e: 3 }, 1, "value").check(txt("125")).correct).toBe(true);
    expect(ex("POW.samebase", { a: 2, x: 5, y: 3, z: 6, kind: "both" }, 3).check({ parts: { exp: txt("2"), value: txt("4") } }).correct).toBe(true);
    expect(ex("POW.nested", { a: 5, x: 2, y: 3, z: 5 }).check({ parts: { exp: txt("1"), value: txt("5") } }).correct).toBe(true);
    expect(ex("POW.sign", { a: 3, e: 2 }, 1, "paren").check(txt("9")).correct).toBe(true);
    expect(ex("POW.sign", { a: 3, e: 2 }, 1, "outside").check(txt("−9")).correct).toBe(true);
    expect(ex("POW.sign", { a: 3, e: 3 }, 1, "paren").check(txt("−27")).correct).toBe(true);
    expect(ex("POW.root", { k: 12, b: 3, extra: 0 }).check(txt("3")).correct).toBe(true);
  });
  test("FRA", () => {
    expect(ex("FRA.parts", { parts: 8, shaded: 3 }, 1, "shaded").check(txt("3/8")).correct).toBe(true);
    expect(ex("FRA.equiv", { a: 3, b: 7, k: 4, up: true }, 1, "numerator").check(txt("12")).correct).toBe(true);
    expect(ex("FRA.reduce", { a: 3, b: 4, g: 18 }).check(txt("3/4")).correct).toBe(true);
    expect(ex("FRA.compare", { fs: [[5, 8], [3, 4], [7, 12]] }, 2, "ascending").check(ids("i2", "i0", "i1")).correct).toBe(true);
    const add = ex("FRA.add", { fs: [[3, 4], [1, 6]] });
    expect(add.check(txt("11/12")).correct).toBe(true);
    expect(add.check(txt("4/10")).matchedTags).toEqual(["CON_FRAC_ADD_DEN"]);
    expect(ex("FRA.sub", { fs: [[7, 10], [2, 5]] }).check(txt("3/10")).correct).toBe(true);
    expect(ex("FRA.mul", { f1: [3, 4], f2: [8, 9], neg: false }).check(txt("2/3")).correct).toBe(true);
    const dv = ex("FRA.div", { f1: [4, 5], f2: [2, 15], neg: false });
    expect(dv.check(txt("6")).correct).toBe(true);
    expect(dv.check(txt("8/75")).matchedTags).toEqual(["CON_FRAC_DIV_INVERSE"]);
    expect(ex("FRA.pow", { f: [3, 4], e: 2, neg: true }).check(txt("9/16")).correct).toBe(true);
    expect(ex("FRA.mixed", { f: [[1, 2], [3, 4], [2, 3], [1, 2]], shape: 1 }).check(txt("3/4")).correct).toBe(true);
    expect(ex("FRA.quantity", { a: 3, b: 8, k: 8 }).check(txt("24")).correct).toBe(true);
  });
  test("DEC", () => {
    expect(ex("DEC.place", { v: J("12.075"), pos: 2 }, 2, "value").check(txt("0,07")).correct).toBe(true);
    const zero = ex("DEC.zero", { v: J("4.05"), extra: 1 }, 1, "trailing");
    expect(zero.g.prompt).toContain("4,050");
    expect(zero.check(ids("yes")).correct).toBe(true);
    expect(ex("DEC.order", { xs: ["0.9", "0.09", "0.099", "0.909"] }, 2, "ascending").check(ids("i1", "i2", "i0", "i3")).correct).toBe(true);
    expect(ex("DEC.round", { v: J("8.746") }, 2, "hundredths").check(txt("8,75")).correct).toBe(true);
    const add = ex("DEC.add", { xs: [J("7.08"), J("2.7")] });
    expect(add.check(txt("9,78")).correct).toBe(true);
    expect(add.check(txt("7,35")).matchedTags).toEqual(["CON_DEC_ALIGN"]);
    expect(ex("DEC.sub", { xs: [J("10"), J("3.875")] }, 3).check(txt("6,125")).correct).toBe(true);
    expect(ex("DEC.scale", { v: J("0.037"), k: 3 }, 2, "mul").check(txt("37")).correct).toBe(true);
    expect(ex("DEC.mul", { a: J("2.4"), b: J("0.35") }).check(txt("0,84")).correct).toBe(true);
    expect(ex("DEC.divint", { qt: J("1.875"), d: 4 }).check(txt("1,875")).correct).toBe(true);
    expect(ex("DEC.divdec", { b: J("0.06"), qt: J("70") }).check(txt("70")).correct).toBe(true);
    const conv = ex("DEC.convert", { v: J("0.375") });
    expect(conv.check(txt("3/8")).correct).toBe(true);
    expect(conv.check(txt("375/1000")).message).toBe("reduce");
    expect(ex("DEC.fromfrac", { a: 7, b: 20 }).check(txt("0,35")).correct).toBe(true);
    expect(ex("DEC.mixed", { a: J("3.5"), b: J("1.2"), c: J("0.3"), d: J("0.8") }).check(txt("2,3")).correct).toBe(true);
    const est = ex("DEC.estimate", { a: 20, b: 3, da: -2, db: 1 }, 2, "product");
    expect(est.check(ids(choiceId(est.g, "60"))).correct).toBe(true);
  });
  test("PAT", () => {
    expect(ex("PAT.quadratic", { n: 13 }, 2, "square").check(txt("13")).correct).toBe(true);
    expect(ex("PAT.quadratic", { n: 8 }, 2, "rect").check(txt("8")).correct).toBe(true);
    expect(ex("PAT.linear", { a: 2, b: 2, n: 19 }, 2, "inverse").check(txt("19")).correct).toBe(true);
    const imp = ex("PAT.possible", { a: 2, b: 2, n: 15, possible: false }, 2, "even");
    expect(imp.g.prompt).toContain("33");
    expect(imp.check({ parts: { possible: ids("no"), reason: ids(imp.g.parts![1]!.choices!.find((c) => c.text.startsWith("Todas las figuras"))!.id), n: txt("0") } }).correct).toBe(true);
    expect(ex("PAT.inverse", { a: "0.75", b: "1.5", n: 7 }).check(txt("7")).correct).toBe(true);
    const rect = ex("PAT.possible", { n: 6, possible: false, off: 8 }, 3, "rect");
    expect(rect.g.prompt).toContain("50");
    expect(rect.check({ parts: { possible: ids("no"), fig: txt("6"), lo: txt("42"), hi: txt("56") } }).correct).toBe(true);
  });
  test("§4.2 problems", () => {
    const museum = ex("APP.data", { s: 24, ticket: "5", k: 4, h: 3, place: 0 }, 2, "museum");
    const senseId = museum.g.parts!.find((x) => x.id === "sense")!.choices!.find((x) => x.text.includes("= 216"))!.id;
    const full = { data: ids("students", "ticket", "bus"), bus: txt("4"), each: txt("9"), total: txt("216"), frac: txt("4/9"), verify: txt("216"), sense: ids(senseId) };
    expect(museum.check({ parts: full }).correct).toBe(true);
    expect(museum.check({ parts: { ...full, bus: txt("19,2") } }).matchedTags).toContain("READ_WRONG_DATA");
    const shop = ex("APP.multistep", { n1: 3, p1: J("2.35"), n2: 2, p2: J("1.4"), note: 15, g1: 0, g2: 1, students: 30, seats: 8 }, 2, "shopping");
    expect(shop.check({ parts: { s1: txt("7,05"), s2: txt("2,80"), total: txt("9,85"), change: txt("5,15") } }).correct).toBe(true);
    expect(ex("APP.units", { piece: "0.45", n: 12 }, 2, "rope").check({ parts: { count: txt("12"), unit: ids(ex("APP.units", { piece: "0.45", n: 12 }, 2, "rope").g.parts![1]!.choices!.find((c) => c.text === "trozos")!.id), verify: txt("5,4") } }).correct).toBe(true);
    expect(ex("APP.prices", { L: "1.5", f: [2, 5], nA: 2, nB: 8, pA: J("1"), pB: J("4") }, 2, "bottle").check({ parts: { used: txt("0,6"), left: txt("0,9"), verify: txt("1,5") } }).correct).toBe(true);
    const lots = ex("APP.sharing", { a: 48, b: 36 }, 2, "lots");
    expect(lots.check({ parts: { strategy: ids("no"), packs: txt("12"), pencils: txt("4"), erasers: txt("3") } }).correct).toBe(true);
    expect(ex("APP.sharing", { a: 12, b: 18 }, 2, "lights").check({ parts: { strategy: ids("yes"), time: txt("36"), flashes: txt("3") } }).correct).toBe(true);
  });
  test("COM.error power chain plants a quotient-rule error on line 2", () => {
    const e = ex("COM.error", { seed: 1, variant: "power" }, 2, "power");
    expect(e.g.parts![0]!.choices!.map((c) => c.text)[1]).toMatch(/^Línea 2:/);
    const spec = e.answer.kind === "steps" ? e.answer.parts.find((p) => p.id === "line")!.spec : null;
    expect(spec).toEqual({ kind: "choice", choiceIds: ["l1"], exactSet: false });
  });
});
