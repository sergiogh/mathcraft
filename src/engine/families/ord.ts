import { defineFamily, Reject } from "../registry";
import { Q, q, m, numSpec, sigs, choices, seeded, pasos } from "./helpers";
import { N, add, sub, mul, div, par, pow, chain, check, evalE, render, solucion, stepsWhy, text, type BinOp, type E } from "./tree";

const res = (e: E, params: Record<string, unknown>, wrong: [Parameters<typeof sigs>[1][number][0], Q | null | (() => Q)][], hint: string, secs = 20) => {
  const ans = evalE(e);
  if (!ans.isInteger()) throw new Reject("non-integer");
  return {
    prompt: "Calcula paso a paso. Respeta la jerarquía de operaciones.", math: render(e), interaction: "number" as const, answer: numSpec(ans, "integer"),
    hints: [hint], workedSolution: solucion(e), errorSignatures: sigs(ans, wrong), params: { ...params, check: { answer: check(e) } }, estimatedSeconds: secs,
  };
};

defineFamily({
  id: "ORD.paren", skillIds: ["ORD.paren"], levels: [1, 2, 3], variants: ["noparen", "paren"],
  sample: (r, level) => ({ a: r.int(10, level === 1 ? 30 : 60), b: r.int(2, 9), c: r.int(2, level === 1 ? 5 : 9), o: r.pick(["+", "-"]) }),
  build: (p, _l, variant) => {
    const { a, b, c } = p as { a: number; b: number; c: number };
    const o = p.o as BinOp;
    if (o === "-" && b * c > a && variant === "noparen") throw new Reject("negative");
    const noparen = chain(N(a), [[o, N(b)], ["*", N(c)]]);
    const paren = mul(par(chain(N(a), [[o, N(b)]])), N(c));
    if (variant === "paren") return res(paren, p, [["CON_PRECEDENCE", evalE(noparen)]], "Primero el paréntesis y después la multiplicación.");
    return res(noparen, p, [["CON_PRECEDENCE", evalE(paren)]], "La multiplicación va antes que la suma y la resta.");
  },
});

defineFamily({
  id: "ORD.powers", skillIds: ["ORD.powers"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ a: r.int(2, 30), b: r.int(2, 5), c: r.int(2, level === 1 ? 4 : 6), e: level === 3 ? 3 : 2 }),
  build: (p) => {
    const { a, b, c, e } = p as { a: number; b: number; c: number; e: number };
    if (c ** e * b > 2000) throw new Reject("big");
    const ex = add(N(a), mul(N(b), pow(N(c), e)));
    return res(ex, p, [["CON_PRECEDENCE", () => Q.of((a + b) * c ** e)], ["CON_PRECEDENCE", () => Q.of(a + (b * c) ** e)], ["CON_POWER_MULT", () => Q.of(a + b * c * e)]],
      "Primero las potencias, después la multiplicación y al final la suma.");
  },
});

defineFamily({
  id: "ORD.chain", skillIds: ["ORD.chain"], levels: [1, 2, 3], variants: ["divmul", "muldiv"],
  sample: (r, level) => ({ b: r.int(2, 9), x: r.int(2, 9), c: r.int(2, level === 1 ? 5 : 9), extra: level === 3 ? r.int(2, 4) : 0 }),
  build: (p, _l, variant) => {
    const { b, x, c, extra } = p as { b: number; x: number; c: number; extra: number };
    const a = b * x;
    let e: E;
    let wrong: Q | null;
    if (variant === "divmul") {
      e = mul(div(N(a), N(b)), N(c));
      wrong = Q.of(a, b * c); // a : (b · c)
    } else {
      // a · c : b: any grouping gives the same value, so no precedence signature applies
      e = div(mul(N(a), N(c)), N(b));
      wrong = null;
    }
    if (extra) e = mul(e, N(extra));
    return res(e, p, [["CON_PRECEDENCE", wrong]], "La multiplicación y la división tienen la misma prioridad: opera de izquierda a derecha.", 12);
  },
});

defineFamily({
  id: "ORD.addsub", skillIds: ["ORD.addsub"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ xs: [r.int(10, 40), r.int(2, 20), r.int(2, 20), ...(level >= 2 ? [r.int(2, 15)] : [])], ops: level >= 2 ? ["-", "+", "-"] : ["-", "+"], neg: level === 3 }),
  build: (p) => {
    const xs = (p.xs as number[]).map((x, i) => (p.neg && i === 2 ? -x : x));
    const os = p.ops as BinOp[];
    const e = chain(N(xs[0]!), os.map((o, i) => [o, N(xs[i + 1]!)] as [BinOp, E]));
    // misconception: group the addition first, a − (b + c)
    const wrong = evalE(chain(N(xs[0]!), [["-", par(add(N(xs[1]!), N(xs[2]!)))], ...os.slice(2).map((o, i) => [o, N(xs[i + 3]!)] as [BinOp, E])]));
    return res(e, p, [["CON_PRECEDENCE", wrong]], "La suma y la resta tienen la misma prioridad: opera de izquierda a derecha.", 15);
  },
});

defineFamily({
  id: "ORD.tree", skillIds: ["ORD.tree"], levels: [1, 2, 3], variants: ["first", "value"],
  sample: (r) => ({ a: r.int(2, 9), b: r.int(2, 5), c: r.int(5, 9), d: r.int(1, 4) }),
  build: (p, level, variant) => {
    const { a, b, c, d } = p as { a: number; b: number; c: number; d: number };
    // a + b · (c − d)²
    const inner = sub(N(c), N(d));
    const e = add(N(a), mul(N(b), pow(par(inner), 2)));
    if (variant === "value" || level === 3) return res(e, p, [["CON_PRECEDENCE", () => Q.of((a + b) * (c - d) ** 2)], ["CON_PRECEDENCE", () => Q.of(a + (b * (c - d)) ** 2)]], "Paréntesis → potencias → · : → + −.", 30);
    const opts = [
      { text: `${c} − ${d}`, ok: true },
      { text: `${a} + ${b}`, tag: "CON_PRECEDENCE" as const },
      { text: `${b} · ${c}`, tag: "CON_PRECEDENCE" as const },
      { text: `el cuadrado`, tag: "CON_PRECEDENCE" as const },
    ];
    const ch = choices(seeded(p), opts[0]!, opts.slice(1));
    return {
      prompt: "¿Qué operación hay que hacer primero?", math: render(e), interaction: "choice", choices: ch.choices, answer: ch.spec,
      hints: ["Busca primero los paréntesis."], workedSolution: pasos([text(e), [`${c} − ${d} = ${c - d}`, "primero el paréntesis"], ...stepsWhy(e).lines.slice(2)], `${c} − ${d}`),
      errorSignatures: ch.sigs, params: { ...p, check: {} }, estimatedSeconds: 10,
    };
  },
});

void text;
