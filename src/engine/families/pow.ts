import { defineFamily, Reject } from "../registry";
import { Q, q, m, numSpec, sigs, choices, seeded, c, pasos, yesNo } from "./helpers";
import { N, mul, div, pow, par, neg, sqrt, sub, add, check, evalE, render, steps, type E } from "./tree";

const sup = (e: number) => String(e).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join("");
const baseTxt = (a: number) => (a < 0 ? `(−${-a})` : String(a));
const fmt = (v: number) => (v < 0 ? `−${-v}` : String(v));
/** Worked solution from the expression tree: one reduction per line, last line is the Resultado. */
const sol = (e: E) => { const s = steps(e); return pasos(s.slice(0, -1), s[s.length - 1]!); };
/** Running products of a repeated factor: 3 · 3 = 9, 9 · 3 = 27 … */
const runProducts = (a: number, e: number): string[] => {
  const out: string[] = [];
  let acc = a;
  for (let i = 2; i <= e; i++) { const nx = acc * a; out.push(`${fmt(acc)} · ${baseTxt(a)} = ${fmt(nx)}`); acc = nx; }
  return out;
};

const res = (e: E, params: Record<string, unknown>, wrong: [Parameters<typeof sigs>[1][number][0], Q | null | (() => Q)][], hint: string, secs = 15) => {
  const ans = evalE(e);
  return {
    prompt: "Calcula.", math: render(e), interaction: "number" as const, answer: numSpec(ans, ans.isInteger() ? "integer" : "any"),
    hints: [hint], workedSolution: sol(e), errorSignatures: sigs(ans, wrong), params: { ...params, check: { answer: check(e) } }, estimatedSeconds: secs,
  };
};

defineFamily({
  id: "POW.repeated", skillIds: ["POW.repeated"], levels: [1, 2], variants: ["notation", "value"], minDistinct: 8,
  sample: (r, level) => ({ a: r.int(2, level === 1 ? 5 : 9), e: r.int(2, level === 1 ? 4 : 5) }),
  build: ({ a, e }, _l, variant) => {
    const prod = m.row(...Array.from({ length: e }, (_, i) => (i ? [m.op("·"), m.num(a)] : [m.num(a)])).flat());
    if (variant === "value") {
      const ans = q(a ** e);
      return {
        prompt: "Calcula el producto.", math: prod, interaction: "number", answer: numSpec(ans, "integer"),
        hints: ["Multiplica paso a paso."], workedSolution: pasos([[`${Array(e).fill(a).join(" · ")} = ${a}${sup(e)}`, "la base se repite como factor"], ...runProducts(a, e)], String(a ** e)),
        errorSignatures: sigs(ans, [["CON_POWER_MULT", q(a * e)]]), params: { a, e, check: { answer: `(${Array(e).fill(a).join("*")})` } }, estimatedSeconds: 10,
      };
    }
    if (a === e) throw new Reject("symmetric");
    const ch = choices(seeded({ a, e }), { text: `${a}${sup(e)}`, math: m.pow(a, e) }, [
      { text: `${e}${sup(a)}`, math: m.pow(e, a), tag: "CON_POWER_MULT" },
      { text: `${a} · ${e}`, math: m.row(a, m.op("·"), e), tag: "CON_POWER_MULT" },
      { text: `${a * e}`, math: m.num(a * e), tag: "CON_POWER_MULT" },
    ]);
    return {
      prompt: "Escribe este producto como una potencia.", math: prod, interaction: "choice", choices: ch.choices, answer: ch.spec,
      hints: ["La base es el factor que se repite; el exponente cuenta cuántas veces aparece."], workedSolution: pasos([[`${a} aparece ${e} veces`, "el exponente cuenta los factores"]], `${a}${sup(e)}`),
      errorSignatures: ch.sigs, params: { a, e, check: {} }, estimatedSeconds: 8,
    };
  },
});

defineFamily({
  id: "POW.value", skillIds: ["POW.value"], levels: [1, 2, 3], variants: ["standard"], minDistinct: 10,
  sample: (r, level) => {
    if (level === 1) return { a: r.int(2, 5), e: r.int(2, 4) };
    if (level === 2) { const a = r.int(2, 10); const maxE = Math.floor(Math.log(100000) / Math.log(a)); return { a, e: r.int(2, Math.min(8, maxE)) }; }
    return r.pick([{ a: 10, e: r.int(2, 6) }, { a: 1, e: r.int(5, 9) }, { a: r.int(2, 9), e: 1 }, { a: r.int(2, 9), e: 0 }, { a: r.int(11, 15), e: 2 }]);
  },
  build: ({ a, e }) => res(pow(N(a), e), { a, e }, [["CON_POWER_MULT", q(a * e)], ["CON_POWER_MULT", e === 0 ? q(0) : null]],
    e === 0 ? "Cualquier número distinto de 0 elevado a 0 es 1." : `${a}${sup(e)} significa multiplicar ${a} por sí mismo ${e} veces.`, 10),
});

defineFamily({
  id: "POW.samebase", skillIds: ["POW.samebase"], levels: [1, 2, 3], variants: ["standard", "negbase"], minDistinct: 10,
  sample: (r, level, variant) => {
    const neg = variant === "negbase";
    const a = r.int(2, neg ? 3 : level === 1 ? 3 : 5);
    const x = r.int(2, 6), y = r.int(2, neg ? 4 : 5);
    const z = level === 3 ? r.int(2, x + y - 1) : 0;
    return { a, x, y, z, kind: level === 2 ? "quotient" : level === 1 ? "product" : "both", neg };
  },
  build: (p) => {
    const { a, x, y, z } = p as { a: number; x: number; y: number; z: number };
    const neg = Boolean(p.neg);
    const kind = p.kind as string;
    const base = neg ? -a : a;
    const B = baseTxt(base);
    let e: E, exp: number, wrongMul: number, wrongQuot: number | null = null;
    if (kind === "product") { e = mul(pow(N(base), x), pow(N(base), y)); exp = x + y; wrongMul = x * y; }
    else if (kind === "quotient") { if (y >= x || (neg && x - y < 2)) throw new Reject("neg exp"); e = div(pow(N(base), x), pow(N(base), y)); exp = x - y; wrongMul = x / y; wrongQuot = x + y; }
    else { e = div(mul(pow(N(base), x), pow(N(base), y)), pow(N(base), z)); exp = x + y - z; wrongMul = x * y - z; wrongQuot = x + y + z; }
    if (a ** exp > 100000) throw new Reject("big");
    const ansExp = q(exp), ansVal = q(base ** exp);
    const wrongPow = (k: number) => (Number.isInteger(k) && k >= 0 && k < (neg ? 12 : 20) ? q(base ** k) : null);
    const line1 = kind === "product" ? [`${B}${sup(x)} · ${B}${sup(y)} = ${B}^(${x} + ${y}) = ${B}${sup(exp)}`, "misma base: sumo los exponentes"]
      : kind === "quotient" ? [`${B}${sup(x)} : ${B}${sup(y)} = ${B}^(${x} − ${y}) = ${B}${sup(exp)}`, "misma base: resto los exponentes"]
      : [`${B}^(${x} + ${y} − ${z}) = ${B}${sup(exp)}`, "misma base: sumo en el producto y resto en la división"];
    const lines: (string | [string, string])[] = [line1 as [string, string], ...runProducts(base, exp)];
    return {
      prompt: neg ? `Expresa como una sola potencia y después calcula su valor. Cuidado con el signo de la base.` : `Expresa como una sola potencia de ${a} y después calcula su valor.`, math: render(e), interaction: "steps",
      parts: [
        { id: "exp", label: `Exponente: ${B}^?`, interaction: "number", points: 1, spec: numSpec(ansExp, "integer") },
        { id: "value", label: "Valor", interaction: "number", points: 1, spec: numSpec(ansVal, "integer"), carry: undefined },
      ],
      hints: ["Misma base: al multiplicar se suman los exponentes y al dividir se restan." + (neg ? " Con base negativa, el signo del valor depende de si el exponente es par o impar." : "")],
      workedSolution: pasos(lines, `${B}${sup(exp)} = ${fmt(base ** exp)}`),
      errorSignatures: [
        ...sigs(ansExp, [["CON_POWER_MULT", Number.isInteger(wrongMul) ? q(wrongMul) : null], ["CON_POWER_QUOTIENT", wrongQuot !== null ? q(wrongQuot) : null]], "exp"),
        ...sigs(ansVal, [["CON_POWER_MULT", wrongPow(wrongMul)], ["CON_POWER_QUOTIENT", wrongQuot !== null ? wrongPow(wrongQuot) : null], ...(neg ? [["CON_SIGN", ansVal.neg()] as [Parameters<typeof sigs>[1][number][0], Q]] : [])], "value"),
      ],
      params: { ...p, check: { exp: `(${exp})`, value: check(e) } }, estimatedSeconds: 30,
    };
  },
});

defineFamily({
  id: "POW.nested", skillIds: ["POW.nested"], levels: [1, 2, 3], variants: ["standard"], minDistinct: 8,
  sample: (r, level) => ({ a: r.int(2, level === 1 ? 3 : 5), x: r.int(2, 3), y: r.int(2, 3), z: level >= 2 ? r.int(1, 8) : 0 }),
  build: (p) => {
    const { a, x, y, z } = p as { a: number; x: number; y: number; z: number };
    const exp = x * y - z;
    if (exp < 0 || a ** exp > 100000) throw new Reject("range");
    const inner = pow(par(pow(N(a), x)), y);
    const e = z ? div(inner, pow(N(a), z)) : inner;
    const ansExp = q(exp);
    return {
      prompt: `Expresa como una sola potencia de ${a} y después calcula su valor.`, math: render(e), interaction: "steps",
      parts: [
        { id: "exp", label: `Exponente: ${a}^?`, interaction: "number", points: 1, spec: numSpec(ansExp, "integer") },
        { id: "value", label: "Valor", interaction: "number", points: 1, spec: numSpec(q(a ** exp), "integer") },
      ],
      hints: ["Una potencia de una potencia multiplica los exponentes: (aᵐ)ⁿ = aᵐˣⁿ."],
      workedSolution: pasos([
        [`(${a}${sup(x)})${sup(y)} = ${a}^(${x} · ${y}) = ${a}${sup(x * y)}`, "potencia de una potencia: multiplico los exponentes"],
        ...(z ? [[`${a}${sup(x * y)} : ${a}${sup(z)} = ${a}${sup(exp)}`, "misma base: resto los exponentes"] as [string, string]] : []),
        ...runProducts(a, exp),
      ], `${a}${sup(exp)} = ${a ** exp}`),
      errorSignatures: sigs(ansExp, [["CON_POWER_NESTED", q(x + y - z)]], "exp"),
      params: { ...p, check: { exp: `(${exp})`, value: check(e) } }, estimatedSeconds: 30,
    };
  },
});

defineFamily({
  id: "POW.sign", skillIds: ["POW.sign"], levels: [1, 2, 3], variants: ["paren", "outside", "compare"], minDistinct: 8,
  sample: (r, level, variant) => ({ a: r.int(2, level === 1 ? 5 : 9), e: r.int(2, variant === "compare" ? 4 : level === 1 ? 3 : 4), combo: level === 3 && variant !== "compare" }),
  build: ({ a, e, combo }, _l, variant) => {
    const inside = pow(N(-a), e);
    const outside = neg(pow(N(a), e));
    if (variant === "compare") {
      const vi = evalE(inside), vo = evalE(outside);
      const same = vi.eq(vo);
      const yn = yesNo(same);
      return {
        prompt: "Calcula las dos potencias y compáralas. Justifica tu respuesta con el valor de cada una.", interaction: "steps",
        parts: [
          { id: "inside", label: `(−${a})${sup(e)}`, interaction: "number", points: 1, spec: numSpec(vi, "integer") },
          { id: "outside", label: `−${a}${sup(e)}`, interaction: "number", points: 1, spec: numSpec(vo, "integer") },
          { id: "same", label: "¿Son iguales?", interaction: "choice", points: 1, choices: yn.choices, spec: yn.spec },
        ],
        hints: ["(−a)ⁿ: el signo menos forma parte de la base. −aⁿ: solo a se eleva a la potencia."],
        workedSolution: pasos([
          [`(−${a})${sup(e)} = ${Array(e).fill(`(−${a})`).join(" · ")} = ${fmt(Number(vi.n))}`, "la base es −" + a],
          [`−${a}${sup(e)} = −(${Array(e).fill(a).join(" · ")}) = ${fmt(Number(vo.n))}`, `solo ${a} se eleva a ${e}; el signo queda fuera`],
          same ? "Con exponente impar los dos valores coinciden" : "Con exponente par los valores son opuestos: no son iguales",
        ], same ? `iguales, los dos valen ${fmt(Number(vi.n))}` : `distintos: ${fmt(Number(vi.n))} y ${fmt(Number(vo.n))}`),
        errorSignatures: [
          ...sigs(vi, [["CON_SIGN", vi.neg()], ["CON_POWER_MULT", q(-a * e)]], "inside"),
          ...sigs(vo, [["CON_SIGN", vo.neg()], ["CON_POWER_MULT", q(-a * e)]], "outside"),
          ...(same ? [] : [{ tag: "CON_SIGN" as const, candidate: ["yes"], partId: "same" }]),
        ],
        params: { a, e, check: { inside: check(inside), outside: check(outside) } }, estimatedSeconds: 40,
      };
    }
    if (combo) {
      const ex = sub(inside, pow(N(a), 2));
      return res(ex, { a, e, combo }, [["CON_SIGN", () => Q.of(-(a ** e) - a * a)], ["CON_SIGN", () => Q.of(a ** e + a * a)]], "(−a)ⁿ: el signo menos forma parte de la base. −aⁿ: solo a se eleva a la potencia.", 25);
    }
    const ex = variant === "paren" ? inside : outside;
    const ans = evalE(ex);
    return res(ex, { a, e }, [["CON_SIGN", ans.neg()], ["CON_POWER_MULT", q(variant === "paren" ? -a * e : -a * e)]],
      variant === "paren" ? `La base es −${a}: multiplica −${a} por sí mismo ${e} veces.` : `Solo ${a} se eleva a ${e}; el signo menos se queda fuera.`, 12);
  },
});

/** Representation change: product ↔ power ↔ value, as a three-row table. */
defineFamily({
  id: "POW.repr", skillIds: ["POW.repeated"], levels: [1, 2], variants: ["table"], minDistinct: 20,
  sample: (r, level) => {
    const hi = level === 1 ? 5 : 9;
    const a1 = r.int(2, hi), e1 = r.int(3, level === 1 ? 4 : 5);
    const a2 = r.int(2, hi), e2 = r.int(2, level === 1 ? 4 : 5);
    const a3 = r.int(2, level === 1 ? 5 : 7), e3 = r.int(2, level === 1 ? 3 : 4);
    return { a1, e1, a2, e2, a3, e3 };
  },
  build: (p) => {
    const { a1, e1, a2, e2, a3, e3 } = p as Record<"a1" | "e1" | "a2" | "e2" | "a3" | "e3", number>;
    if (a1 ** e1 > 10000 || a2 ** e2 > 10000 || a3 ** e3 > 10000) throw new Reject("big");
    if (a1 === e1 || a2 === e2) throw new Reject("symmetric");
    const v1 = a1 ** e1, v2 = a2 ** e2, v3 = a3 ** e3;
    const prod1 = Array(e1).fill(a1).join(" · ");
    return {
      prompt: "Completa la tabla: cada fila es el mismo número escrito como producto, como potencia y como valor.", interaction: "steps",
      parts: [
        { id: "r1e", label: `Fila 1: ${prod1} | ${a1}^? | ?  (exponente)`, interaction: "number", points: 1, spec: numSpec(q(e1), "integer") },
        { id: "r1v", label: "Fila 1: valor", interaction: "number", points: 1, spec: numSpec(q(v1), "integer") },
        { id: "r2f", label: `Fila 2: ? | ${a2}${sup(e2)} | ?  (¿cuántas veces aparece el ${a2} como factor?)`, interaction: "number", points: 1, spec: numSpec(q(e2), "integer") },
        { id: "r2v", label: "Fila 2: valor", interaction: "number", points: 1, spec: numSpec(q(v2), "integer") },
        { id: "r3e", label: `Fila 3: ? | ${a3}^? | ${v3}  (exponente, con base ${a3})`, interaction: "number", points: 1, spec: numSpec(q(e3), "integer") },
      ],
      hints: ["El exponente cuenta los factores iguales; el valor se obtiene multiplicando, no sumando ni usando el exponente como factor."],
      workedSolution: pasos([
        [`${prod1} = ${a1}${sup(e1)}`, "el factor que se repite es la base"], ...runProducts(a1, e1),
        [`${a2}${sup(e2)} = ${Array(e2).fill(a2).join(" · ")}`, "el exponente dice cuántos factores"], ...runProducts(a2, e2),
        [`${v3} = ${Array(e3).fill(a3).join(" · ")} = ${a3}${sup(e3)}`, `${a3} multiplicado ${e3} veces da ${v3}`],
      ], `${a1}${sup(e1)} = ${v1}; ${a2}${sup(e2)} = ${v2}; ${v3} = ${a3}${sup(e3)}`),
      errorSignatures: [
        ...sigs(q(v1), [["CON_POWER_MULT", q(a1 * e1)]], "r1v"),
        ...sigs(q(v2), [["CON_POWER_MULT", q(a2 * e2)]], "r2v"),
        ...sigs(q(e3), [["CON_POWER_MULT", q(v3 / a3)]], "r3e"),
      ],
      params: { ...p, check: { r1e: `(${e1})`, r1v: `(${Array(e1).fill(a1).join("*")})`, r2f: `(${e2})`, r2v: `(${Array(e2).fill(a2).join("*")})`, r3e: `(${e3})` } }, estimatedSeconds: 60,
    };
  },
});

defineFamily({
  id: "POW.root", skillIds: ["POW.root"], levels: [1, 2, 3], variants: ["standard"], minDistinct: 12,
  sample: (r, level) => ({ k: r.int(1, level === 1 ? 12 : 15), b: level === 1 ? 0 : r.int(2, 5), extra: level === 3 ? r.int(2, 9) : 0 }),
  build: ({ k, b, extra }) => {
    let e: E = sqrt(N(k * k));
    if (b) e = sub(e, pow(N(b), 2));
    if (extra) e = add(e, mul(N(extra), sqrt(N(4))));
    // misconceptions: b² read as 2b; √n read as n : 2
    const wrong: [Parameters<typeof sigs>[1][number][0], Q | null][] = b ? [["CON_POWER_MULT", q(k - 2 * b + 2 * extra)]] : [["CON_POWER_MULT", Q.of(k * k, 2)]];
    return res(e, { k, b, extra }, wrong, "√n es el número que, multiplicado por sí mismo, da n.", 15);
  },
});

void c;
