import { defineFamily, Reject, type GeneratedPart } from "../registry";
import type { Rng } from "../prng";
import { Q, q, m, numSpec, sigs, c, signed, seeded, t, pasos, choices } from "./helpers";
import { N, add, sub, mul, div, par, chain, check, evalE, render, steps, text, type BinOp, type E } from "./tree";

/** Plain signed integer: −7. */
const sg = (n: number) => (n < 0 ? `−${-n}` : String(n));
/** Signed integer inside an expression: (−7). */
const pr = (n: number) => (n < 0 ? `(−${-n})` : String(n));
type Line = string | [string, string];

/** Left-to-right chain of + and − over signed integers, one operation per line. */
function chainLines(arr: number[], os: BinOp[]): { lines: Line[]; value: number } {
  const lines: Line[] = [];
  let acc = arr[0]!;
  arr.slice(1).forEach((x, i) => {
    const minus = os[i] === "-";
    const sym = minus ? "−" : "+";
    const next = minus ? acc - x : acc + x;
    if (x < 0) {
      const eq = minus ? "+" : "−";
      lines.push([`${sg(acc)} ${sym} ${pr(x)} = ${sg(acc)} ${eq} ${-x}`, minus ? "restar un negativo es sumar su opuesto" : "sumar un negativo es restar"]);
      lines.push(`${sg(acc)} ${eq} ${-x} = ${sg(next)}`);
    } else lines.push(`${sg(acc)} ${sym} ${x} = ${sg(next)}`);
    acc = next;
  });
  return { lines, value: acc };
}
const signWhy = (a: number, b: number) => (a < 0 === b < 0 ? "signos iguales: resultado positivo" : "signos distintos: resultado negativo");
/** Generic solution from the expression tree: each state but the last is a line, the last is the result. */
const treeSteps = (e: E) => { const s = steps(e); return pasos(s.slice(0, -1), s[s.length - 1]!); };

const numRes = (e: E, extra: Record<string, unknown>, wrong: [Parameters<typeof sigs>[1][number][0], Q | null | (() => Q)][], hint: string, secs: number) => {
  const ans = evalE(e);
  return {
    prompt: "Calcula.", math: render(e), interaction: "number" as const, answer: numSpec(ans, "integer"),
    hints: [hint], workedSolution: treeSteps(e), errorSignatures: sigs(ans, wrong), params: { ...extra, check: { answer: check(e) } }, estimatedSeconds: secs,
  };
};

function orderSolution(sortedXs: number[], desc: boolean): string[] {
  const rel = desc ? " > " : " < ";
  const negs = sortedXs.filter((x) => x < 0);
  const lines: Line[] = [["Los negativos están a la izquierda del 0 y los positivos a la derecha", "más a la izquierda es menor"]];
  if (negs.length >= 2) lines.push([negs.map(t).join(rel), "entre negativos, el que tiene mayor valor sin signo es el menor"]);
  return pasos(lines, sortedXs.map(t).join(rel));
}

defineFamily({
  id: "INT.order", skillIds: ["INT.order"], levels: [1, 2, 3], variants: ["ascending", "descending"],
  sample: (r: Rng, level) => {
    const hi = level === 1 ? 12 : level === 2 ? 100 : 30;
    const xs = new Set<number>();
    while (xs.size < (level === 1 ? 4 : 5)) xs.add(level === 1 && xs.size === 0 ? 0 : signed(r, 1, hi));
    const arr = [...xs];
    if (level === 3) { const a = Math.abs(arr[1]!); arr[2] = -arr[1]!; if (arr.filter((x) => Math.abs(x) === a).length < 2) throw new Reject("opp"); }
    if (new Set(arr).size !== arr.length) throw new Reject("dup");
    return { xs: arr };
  },
  build: ({ xs }, _l, variant) => {
    const desc = variant === "descending";
    const items = (xs as number[]).map((x, i) => ({ id: `i${i}`, text: t(x), math: JSON.stringify(m.num(x)) }));
    const sorted = [...(xs as number[])].map((x, i) => ({ x, id: `i${i}` })).sort((a, b) => (desc ? b.x - a.x : a.x - b.x));
    const byAbs = [...sorted].sort((a, b) => (desc ? Math.abs(b.x) - Math.abs(a.x) : Math.abs(a.x) - Math.abs(b.x)));
    return {
      prompt: `Ordena estos números de ${desc ? "mayor a menor" : "menor a mayor"}.`, interaction: "order" as const, items,
      answer: { kind: "order" as const, itemIds: sorted.map((s) => s.id) },
      hints: ["Imagina la recta numérica: los números más a la izquierda son menores. −7 está a la izquierda de −2."],
      workedSolution: orderSolution(sorted.map((s) => s.x), desc),
      errorSignatures: [{ tag: "CON_SIGN" as const, candidate: byAbs.map((s) => s.id) }].filter((s) => s.candidate.join() !== sorted.map((x) => x.id).join()),
      params: { xs, check: {} }, estimatedSeconds: 15,
    };
  },
});

defineFamily({
  id: "INT.opposite", skillIds: ["INT.opposite"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r) => ({ a: signed(r, 1, 50) }),
  build: ({ a }, level) => {
    const depth = level;
    let node = m.num(a);
    for (let i = 0; i < depth - 1; i++) node = m.row(m.op("−"), m.paren(node));
    const val = depth % 2 === 1 ? -a : a;
    const prompt = depth === 1 ? "¿Cuál es el opuesto de este número?" : "Simplifica.";
    const math = depth === 1 ? node : m.row(m.op("−"), m.paren(node));
    const ansExpr = depth === 1 ? `(-(${a}))` : `${"(-".repeat(depth)}(${a})${")".repeat(depth)}`;
    const ans = q(depth === 1 ? -a : depth % 2 === 0 ? a : -a);
    void val;
    return {
      prompt, math, interaction: "number", answer: numSpec(ans, "integer"),
      hints: ["Cada signo menos delante de un paréntesis cambia el signo una vez."], workedSolution: pasos([[`${depth} ${depth > 1 ? "cambios" : "cambio"} de signo`, "cada signo menos delante de un paréntesis cambia el signo"]], t(ans)),
      errorSignatures: sigs(ans, [["CON_SIGN", ans.neg()]]), params: { a, depth, check: { answer: ansExpr } }, estimatedSeconds: 6,
    };
  },
});

defineFamily({
  id: "INT.add", skillIds: ["INT.add"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    const hi = level === 1 ? 12 : 100;
    const xs = [signed(r, 1, hi), signed(r, 1, hi)];
    if (level === 3) xs.push(signed(r, 1, 50));
    if (xs.every((x) => x > 0)) xs[0] = -xs[0]!;
    return { xs };
  },
  build: ({ xs }) => {
    const arr = xs as number[];
    const e = chain(N(arr[0]!), arr.slice(1).map((x) => ["+", N(x)] as [BinOp, E]));
    const sumAbs = arr.reduce((s, x) => s + Math.abs(x), 0);
    const total = arr.reduce((s, x) => s + x, 0);
    const sol = chainLines(arr, arr.slice(1).map(() => "+" as BinOp));
    return {
      ...numRes(e, { xs }, [["CON_SIGN", q(-total)], ["CON_SIGN", q(sumAbs)], ["CON_SIGN", q(-sumAbs)]],
        `Empieza en ${t(arr[0]!)} en la recta numérica; sumar un número negativo te mueve a la izquierda.`, 8),
      workedSolution: pasos(sol.lines, sg(sol.value)),
    };
  },
});

defineFamily({
  id: "INT.sub", skillIds: ["INT.sub"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    const hi = level === 1 ? 12 : 100;
    if (level === 3) return { xs: [signed(r, 1, 20), r.int(1, 20), signed(r, 1, 20)], ops: ["+", "-"] };
    return { xs: [signed(r, 1, hi), signed(r, 1, hi)], ops: ["-"] };
  },
  build: ({ xs, ops }) => {
    const arr = xs as number[], os = ops as BinOp[];
    const e = chain(N(arr[0]!), os.map((o, i) => [o, N(arr[i + 1]!)] as [BinOp, E]));
    const ans = evalE(e);
    // sign misconception: treating "− (−b)" as "− b"
    const wrongTerms = arr.map((x, i) => (i > 0 && os[i - 1] === "-" && x < 0 ? -x : x));
    const wrong = chain(N(wrongTerms[0]!), os.map((o, i) => [o, N(wrongTerms[i + 1]!)] as [BinOp, E]));
    // dropping the sign of the first partial result: −8 + 5 → 3 (the pupil's real exam slip)
    const p1 = arr[0]! + arr[1]!;
    const dropped = os.length === 2 ? q(Math.abs(p1) - arr[2]!) : null;
    const sol = chainLines(arr, os);
    return {
      ...numRes(e, { xs, ops }, [["CON_SIGN", evalE(wrong)], ["CON_SIGN", ans.neg()], ["CON_SIGN", dropped]], "Restar un número es sumar su opuesto: a − (−b) = a + b.", 12),
      workedSolution: pasos(sol.lines, sg(sol.value)),
    };
  },
});

defineFamily({
  id: "INT.dblneg", skillIds: ["INT.dblneg"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    const n = level === 1 ? 2 : level === 2 ? 3 : 4;
    const xs = [signed(r, 1, 20)];
    const os: BinOp[] = [];
    for (let i = 1; i < n; i++) { os.push(r.pick(["+", "-"])); xs.push(-r.int(1, 20)); }
    if (!os.includes("-")) os[0] = "-";
    return { xs, ops: os };
  },
  build: ({ xs, ops }) => {
    const arr = xs as number[], os = ops as BinOp[];
    const e = chain(N(arr[0]!), os.map((o, i) => [o, N(arr[i + 1]!)] as [BinOp, E]));
    const ans = evalE(e);
    const wrongTerms = arr.map((x, i) => (i > 0 && os[i - 1] === "-" ? -x : x));
    const wrong = chain(N(wrongTerms[0]!), os.map((o, i) => [o, N(wrongTerms[i + 1]!)] as [BinOp, E]));
    const simplified = arr.slice(1).map((x, i) => `${os[i] === "-" ? "+" : "−"} ${Math.abs(x)}`).join(" ");
    return {
      ...numRes(e, { xs, ops }, [["CON_SIGN", evalE(wrong)], ["CON_SIGN", ans.neg()]], "Reescribe primero: − (−b) pasa a ser + b, y + (−b) pasa a ser − b.", 15),
      workedSolution: pasos([[text(e), "quita los paréntesis: − (−b) = + b y + (−b) = − b"], `${t(arr[0]!)} ${simplified}`, ...chainLines(arr.map((x, i) => (i > 0 ? Math.abs(x) : x)), os.map((o) => (o === "-" ? "+" : "-") as BinOp)).lines.map((l) => l)], t(ans)),
    };
  },
});

defineFamily({
  id: "INT.mul", skillIds: ["INT.mul"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ xs: level === 2 ? [signed(r, 1, 9), signed(r, 1, 9), signed(r, 1, 5)] : [signed(r, 1, level === 1 ? 12 : 20), signed(r, 1, 12)] }),
  build: ({ xs }) => {
    const arr = xs as number[];
    const e = chain(N(arr[0]!), arr.slice(1).map((x) => ["*", N(x)] as [BinOp, E]));
    const ans = evalE(e);
    const negs = arr.filter((x) => x < 0).length;
    const lines: Line[] = [];
    let acc = arr[0]!;
    for (const x of arr.slice(1)) { const nx = acc * x; lines.push([`${sg(acc)} · ${pr(x)} = ${sg(nx)}`, signWhy(acc, x)]); acc = nx; }
    return {
      ...numRes(e, { xs }, [["CON_SIGN", ans.neg()]], `Cuenta los factores negativos: ${negs} → el resultado es ${negs % 2 ? "negativo" : "positivo"}.`, 8),
      workedSolution: pasos(lines, sg(acc)),
    };
  },
});

defineFamily({
  id: "INT.div", skillIds: ["INT.div"], levels: [1, 2, 3], variants: ["standard", "muldiv"],
  sample: (r, level, variant) => {
    if (variant === "muldiv") {
      const a = signed(r, 2, 12), b = signed(r, 2, 6);
      const divisors = [2, 3, 4, 6].map((d) => (r.chance(0.5) ? -d : d)).filter((d) => (a * b) % d === 0);
      if (!divisors.length) throw new Reject("no divisor");
      return { a, b, d: r.pick(divisors), qt: 0 };
    }
    const d = signed(r, 2, level === 1 ? 9 : 15), qt = signed(r, 1, level === 1 ? 10 : 20);
    return { a: 0, b: 0, d, qt };
  },
  build: ({ a, b, d, qt }, _l, variant) => {
    if (variant === "muldiv") {
      const e = div(mul(N(a), N(b)), N(d));
      const ab = a * b;
      return {
        // 72 is the pupil's real exam slip: multiplying by the last number instead of dividing
        ...numRes(e, { a, b, d }, [["CON_SIGN", evalE(e).neg()], ["READ_WRONG_OPERATION", q(ab * d)], ["CON_SIGN", q(Math.abs(ab) / Math.abs(d))]], "Trabaja de izquierda a derecha: primero el producto y luego la división. Cuidado con los signos.", 15),
        workedSolution: pasos([[`${sg(a)} · ${pr(b)} = ${sg(ab)}`, signWhy(a, b)], [`${sg(ab)} : ${pr(d)} = ${sg(ab / d)}`, signWhy(ab, d)]], sg(ab / d)),
      };
    }
    const e = div(N(d * qt), N(d));
    return {
      ...numRes(e, { d, qt }, [["CON_SIGN", evalE(e).neg()]], "Signos iguales dan un cociente positivo; signos distintos, uno negativo.", 8),
      workedSolution: pasos([[`${sg(d * qt)} : ${pr(d)} = ${sg(qt)}`, signWhy(d * qt, d)]], sg(qt)),
    };
  },
});

defineFamily({
  id: "INT.mixed", skillIds: ["INT.mixed"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    // a ± b · c ∓ (d)
    return { a: signed(r, 1, 20), b: signed(r, 2, 9), c: signed(r, 2, 6), d: signed(r, 1, 15), o1: r.pick(["+", "-"]), o2: r.pick(["+", "-"]), withPar: level >= 2 && r.chance(0.5) };
  },
  build: (p) => {
    const { a, b, c: cc, d } = p as { a: number; b: number; c: number; d: number };
    const o1 = p.o1 as BinOp, o2 = p.o2 as BinOp;
    const e = p.withPar ? chain(N(a), [[o1, par(chain(N(b), [["-", N(d)]]))], ["*", N(cc)]]) : chain(N(a), [[o1, N(b)], ["*", N(cc)], [o2, N(d)]]);
    const ltr = p.withPar ? evalE(sub(mul(add(N(a), N(b)), N(cc)), N(d))) : evalE(chain(N(evalE(mul(par(chain(N(a), [[o1, N(b)]])), N(cc)))), [[o2, N(d)]]));
    return numRes(e, { ...p }, [["CON_PRECEDENCE", ltr], ["CON_SIGN", evalE(e).neg()]], "Primero las multiplicaciones y luego las sumas y restas. Cada signo va con su número.", 25);
  },
});

/** Number line: place 4–5 integers, order them with "<", and explain the comparison of two negatives. */
defineFamily({
  id: "INT.line", skillIds: ["INT.order"], levels: [1, 2, 3], variants: ["place"], minDistinct: 30,
  sample: (r: Rng, level) => {
    const hi = level === 1 ? 9 : level === 2 ? 30 : 99;
    const n = level === 1 ? 4 : 5;
    const xs = new Set<number>();
    while (xs.size < n) xs.add(xs.size === 0 && level > 1 && r.chance(0.5) ? 0 : signed(r, 1, hi));
    const arr = r.shuffle([...xs]);
    if (arr.filter((x) => x < 0).length < 2) throw new Reject("need two negatives");
    if (arr.join() === [...arr].sort((a, b) => a - b).join()) throw new Reject("already sorted");
    return { xs: arr };
  },
  build: ({ xs }) => {
    const arr = xs as number[];
    const sortedXs = [...arr].sort((a, b) => a - b);
    const idOf = (x: number) => `i${arr.indexOf(x)}`;
    const items = arr.map((x, i) => ({ id: `i${i}`, text: t(x), math: JSON.stringify(m.num(x)) }));
    const byAbs = [...sortedXs].sort((a, b) => Math.abs(a) - Math.abs(b) || a - b).map(idOf);
    const negs = sortedXs.filter((x) => x < 0);
    const [lo, hi] = [negs[0]!, negs[1]!];
    const least = sortedXs[0]!;
    const nearest = [...sortedXs].sort((a, b) => Math.abs(a) - Math.abs(b))[0]!;
    const why = choices(seeded({ xs }), { text: `${t(lo)} está más a la izquierda que ${t(hi)}, así que ${t(lo)} < ${t(hi)}` }, [
      { text: `${t(lo)} tiene un número mayor sin el signo, así que ${t(lo)} > ${t(hi)}`, tag: "CON_SIGN" },
      { text: `${t(lo)} está más a la derecha que ${t(hi)}, así que ${t(lo)} > ${t(hi)}`, tag: "CON_SIGN" },
      { text: "Los dos son negativos, así que no se pueden comparar" },
    ]);
    const parts: GeneratedPart[] = [
      { id: "order", label: "Ordena de menor a mayor: el primero es el que está más a la izquierda", interaction: "order", points: 2, items, spec: { kind: "order", itemIds: sortedXs.map(idOf) } },
      { id: "min", label: "¿Qué número está más a la izquierda de todos?", interaction: "number", points: 1, spec: numSpec(q(least), "integer") },
      { id: "why", label: `Compara ${t(lo)} y ${t(hi)}. ¿Cuál es la explicación correcta?`, interaction: "choice", points: 1, choices: why.choices, spec: why.spec },
    ];
    const orderSig = byAbs.join() !== sortedXs.map(idOf).join() ? [{ tag: "CON_SIGN" as const, candidate: byAbs, partId: "order" }] : [];
    return {
      prompt: `Sitúa estos números en la recta numérica: ${arr.map(t).join("; ")}. Ordénalos con el signo «<».`, interaction: "steps", parts,
      hints: ["En la recta numérica, cuanto más a la izquierda, menor es el número.", "Entre dos negativos es menor el que está más lejos del 0."],
      workedSolution: pasos([
        ["Negativos a la izquierda del 0, positivos a la derecha", "más a la izquierda es menor"],
        [`${t(lo)} < ${t(hi)}`, `${t(lo)} está más a la izquierda que ${t(hi)}`],
      ], sortedXs.map(t).join(" < ")),
      errorSignatures: [...orderSig, ...why.sigs.map((s) => ({ ...s, partId: "why" })), ...sigs(q(least), [["CON_SIGN", q(nearest)]], "min")],
      params: { xs, check: { min: c(least) } }, estimatedSeconds: 60,
    };
  },
});

void seeded; void sub;
