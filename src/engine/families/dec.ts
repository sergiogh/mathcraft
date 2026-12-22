import { defineFamily, Reject } from "../registry";
import type { Rng } from "../prng";
import { gcd } from "@/math/numtheory";
import { Q, q, m, numSpec, sigs, c, t, choices, seeded, yesNo, randDec, plural, pasos } from "./helpers";
import { N, add, sub, mul, div, par, check, evalE, render, steps, type E } from "./tree";
import type { ErrorTag } from "../types";

const D = (v: Q) => N(v, "dec");
const scaleOf = (v: Q) => v.decimalScale() ?? 0;
const pow10 = (k: number) => Q.of(10n ** BigInt(k));
/** Digits of v as an integer, ignoring the comma: 7,08 → 708. */
const digitsInt = (v: Q) => v.mul(pow10(scaleOf(v)));

/** Generic solution from the expression tree: each state but the last is a line, the last is the result. */
const treeSteps = (e: E) => { const s = steps(e); return pasos(s.slice(0, -1), s[s.length - 1]!); };

const decRes = (e: E, params: Record<string, unknown>, wrong: [ErrorTag, Q | null | (() => Q)][], hint: string, secs = 25, prompt = "Calcula.") => {
  const ans = evalE(e);
  if (!ans.isFiniteDecimal() || scaleOf(ans) > 4) throw new Reject("result scale");
  return {
    prompt, math: render(e), interaction: "number" as const, answer: numSpec(ans, "decimal"),
    hints: [hint], workedSolution: treeSteps(e), errorSignatures: sigs(ans, wrong), params: { ...params, check: { answer: check(e) } }, estimatedSeconds: secs,
  };
};

const PLACE = ["unidades", "décimas", "centésimas", "milésimas"];

defineFamily({
  id: "DEC.place", skillIds: ["DEC.place"], levels: [1, 2, 3], variants: ["value", "name"],
  sample: (r, level) => ({ v: randDec(r, level === 1 ? 2 : 3, 1, level === 1 ? 20 : 99).toJSON(), pos: r.int(1, level === 1 ? 2 : 3) }),
  build: (p, _l, variant) => {
    const v = Q.fromJSON(p.v as never);
    const pos = Math.min(p.pos as number, scaleOf(v));
    const digit = Number(digitsInt(v).n % 10n ** BigInt(scaleOf(v) - pos + 1) / 10n ** BigInt(scaleOf(v) - pos));
    if (digit === 0) throw new Reject("zero digit");
    const count = t(v).split("").filter((ch) => ch === String(digit)).length;
    if (count > 1) throw new Reject("ambiguous digit");
    const value = Q.of(digit, 10 ** pos);
    if (variant === "name") {
      const ch = choices(seeded(p), { text: PLACE[pos]! }, PLACE.filter((_, i) => i !== pos).map((x) => ({ text: x, tag: "CON_DEC_SCALE" as const })));
      return {
        prompt: `En ${t(v)}, ¿en qué posición está la cifra ${digit}?`, interaction: "choice", choices: ch.choices, answer: ch.spec,
        hints: ["Después de la coma: décimas, centésimas, milésimas."], workedSolution: pasos([[`${t(v)}: el ${digit} está en las ${PLACE[pos]}`, "después de la coma: décimas, centésimas, milésimas"]], `${PLACE[pos]} (vale ${t(value)})`),
        errorSignatures: ch.sigs, params: { ...p, check: {} }, estimatedSeconds: 10,
      };
    }
    return {
      prompt: `¿Cuál es el valor de la cifra ${digit} en ${t(v)}? Escríbelo como número decimal.`, interaction: "number", answer: numSpec(value, "decimal"),
      hints: ["Después de la coma: décimas, centésimas, milésimas."], visual: { kind: "table", header: ["U", "d", "c", "m"].slice(0, scaleOf(v) + 1), rows: [] },
      workedSolution: pasos([[`El ${digit} está en las ${PLACE[pos]}`, "después de la coma: décimas, centésimas, milésimas"], `${digit} ${PLACE[pos]} = ${t(value)}`], t(value)),
      errorSignatures: sigs(value, [["CON_DEC_SCALE", Q.of(digit, 10 ** (pos - 1))], ["CON_DEC_SCALE", Q.of(digit, 10 ** (pos + 1))], ["CON_DEC_SCALE", q(digit)]]),
      params: { ...p, check: { answer: `${digit}/${10 ** pos}` } }, estimatedSeconds: 12,
    };
  },
});

defineFamily({
  id: "DEC.zero", skillIds: ["DEC.zero"], levels: [1, 2], variants: ["trailing", "inserted"],
  sample: (r) => ({ v: randDec(r, r.int(1, 2), 0, 50).toJSON(), extra: r.int(1, 2) }),
  build: (p, _l, variant) => {
    const v = Q.fromJSON(p.v as never);
    const s = t(v);
    const trailing = s + "0".repeat(p.extra as number);
    const [ip, fp] = s.split(",");
    const inserted = `${ip},0${fp}`;
    const other = variant === "trailing" ? trailing : inserted;
    const equal = variant === "trailing";
    const yn = yesNo(equal);
    return {
      prompt: `¿Es ${s} igual a ${other}?`, interaction: "truefalse", choices: yn.choices, answer: yn.spec,
      hints: ["Compara cifra a cifra en cada posición: décimas con décimas, centésimas con centésimas."],
      workedSolution: equal ? pasos([[`${s} = ${trailing}`, "los ceros añadidos al final no cambian el valor"]], "sí, son iguales") : pasos([[`${s} ≠ ${inserted}`, "el cero desplaza las cifras a posiciones menores"]], "no, no son iguales"),
      errorSignatures: [{ tag: "CON_DEC_COMPARE", candidate: [equal ? "no" : "yes"] }], params: { ...p, check: {} }, estimatedSeconds: 8,
    };
  },
});

defineFamily({
  id: "DEC.order", skillIds: ["DEC.order"], levels: [1, 2, 3], variants: ["ascending", "descending"],
  sample: (r: Rng, level) => {
    if (level === 2) {
      const d = r.int(1, 9), e = r.int(1, 9);
      return { xs: r.shuffle([`0.${d}`, `0.0${d}`, `0.0${d}${e}`, `0.${d}0${e}`]) };
    }
    const xs = new Set<string>();
    while (xs.size < (level === 1 ? 4 : 5)) xs.add(randDec(r, r.int(1, level === 1 ? 2 : 3), 0, level === 1 ? 10 : 3, false).toString());
    return { xs: [...xs].map((s) => { const v = Q.of(BigInt(s.split("/")[0]!), BigInt(s.split("/")[1] ?? "1")); return t(v).replace(",", "."); }) };
  },
  build: ({ xs }, _l, variant) => {
    const vals = (xs as string[]).map((s) => Q.parseDecimal(s));
    if (new Set(vals.map(String)).size !== vals.length) throw new Reject("dup");
    const desc = variant === "descending";
    const items = vals.map((v, i) => ({ id: `i${i}`, text: t(v), math: JSON.stringify(m.num(v)) }));
    const sorted = vals.map((v, i) => ({ v, id: `i${i}` })).sort((a, b) => (desc ? b.v.cmp(a.v) : a.v.cmp(b.v)));
    // misconception: more digits means a bigger number
    const byLen = [...sorted].sort((a, b) => (desc ? -1 : 1) * (t(a.v).length - t(b.v).length || Number(digitsInt(a.v).n - digitsInt(b.v).n)));
    return {
      prompt: `Ordena de ${desc ? "mayor a menor" : "menor a mayor"}.`, interaction: "order", items, answer: { kind: "order", itemIds: sorted.map((s) => s.id) },
      hints: ["Escríbelos todos con las mismas cifras decimales añadiendo ceros y compara."],
      workedSolution: pasos([[vals.map((v) => t(v)).join("; "), "escríbelos con las mismas cifras decimales y compara"]], sorted.map((s) => t(s.v)).join(desc ? " > " : " < ")),
      errorSignatures: byLen.map((x) => x.id).join() !== sorted.map((x) => x.id).join() ? [{ tag: "CON_DEC_COMPARE", candidate: byLen.map((x) => x.id) }] : [],
      params: { xs, check: {} }, estimatedSeconds: 30,
    };
  },
});

defineFamily({
  id: "DEC.line", skillIds: ["DEC.line"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ start: level === 1 ? r.int(0, 9) : r.int(0, 99), k: r.int(1, 9) }),
  build: ({ start, k }, level) => {
    const step = Q.of(1, 10 ** level);
    const from = level === 1 ? q(start) : Q.of(start, 10 ** (level - 1));
    const to = from.add(step.mul(q(10)));
    const ans = from.add(step.mul(q(k)));
    return {
      prompt: `La recta numérica va de ${t(from)} a ${t(to)} en 10 pasos iguales. ¿Qué número señala la flecha?`,
      visual: { kind: "numberline", from: t(from), to: t(to), ticks: 10, mark: k }, interaction: "number", answer: numSpec(ans, "decimal"),
      hints: [`Cada paso mide ${t(step)}.`], workedSolution: pasos([[`(${t(to)} − ${t(from)}) : 10 = ${t(step)}`, "cada paso mide lo mismo"], [`${t(from)} + ${k} · ${t(step)} = ${t(ans)}`, `la flecha está en el paso ${k}`]], t(ans)),
      errorSignatures: sigs(ans, [["CON_DEC_SCALE", from.add(step.mul(q(10 * k)))], ["CON_DEC_SCALE", from.add(step.mul(Q.of(k, 10)))]]),
      params: { start, k, check: { answer: `${c(from)}+${k}*${c(step)}` } }, estimatedSeconds: 15,
    };
  },
});

function roundHalfUp(v: Q, places: number): Q {
  const s = v.mul(pow10(places));
  const f = (s.n * 2n + s.d) / (2n * s.d); // floor(s + 1/2) for s ≥ 0
  return Q.of(f, 10n ** BigInt(places));
}
const truncate = (v: Q, places: number) => { const s = v.mul(pow10(places)); return Q.of(s.n / s.d, 10n ** BigInt(places)); };

defineFamily({
  id: "DEC.round", skillIds: ["DEC.round"], levels: [1, 2, 3], variants: ["tenths", "hundredths", "units"],
  sample: (r, level, variant) => ({ v: randDec(r, level === 1 && variant !== "hundredths" ? 2 : 3, 0, level === 3 ? 999 : 99).toJSON() }),
  build: (p, _l, variant) => {
    const v = Q.fromJSON(p.v as never);
    const places = variant === "units" ? 0 : variant === "tenths" ? 1 : 2;
    if (places >= scaleOf(v)) throw new Reject("nothing to round");
    const ans = roundHalfUp(v, places);
    const tr = truncate(v, places);
    return {
      prompt: `Redondea ${t(v)} a las ${variant === "units" ? "unidades" : variant === "tenths" ? "décimas" : "centésimas"}.`, interaction: "number", answer: numSpec(ans, "decimal"),
      hints: [`Mira solo la cifra que va justo después de las ${variant === "units" ? "unidades" : variant === "tenths" ? "décimas" : "centésimas"}: si es 5 o más, se redondea hacia arriba.`],
      workedSolution: pasos([[`Te quedas con ${places} ${plural(places, "cifra decimal", "cifras decimales")}`, "mira la cifra siguiente: 5 o más, sube"], `${t(v)} ≈ ${t(ans)}`], t(ans)),
      errorSignatures: sigs(ans, [["CON_DEC_ROUND", tr], ["CON_DEC_ROUND", places + 1 <= 3 ? roundHalfUp(v, places + 1) : null], ["CON_DEC_ROUND", places > 0 ? roundHalfUp(v, places - 1) : null]]),
      params: { ...p, check: { answer: c(ans) } }, estimatedSeconds: 12,
    };
  },
});

defineFamily({
  id: "DEC.estimate", skillIds: ["DEC.estimate"], levels: [1, 2, 3], variants: ["product", "sum"],
  sample: (r, level) => ({ a: r.int(2, level === 1 ? 9 : 49), b: r.int(2, 9), da: r.pick([-2, -1, 1, 2]), db: r.pick([-1, 1]) }),
  build: (p, _l, variant) => {
    const { a, b, da, db } = p as { a: number; b: number; da: number; db: number };
    const x = q(a).add(Q.of(da, 10)), y = q(b).add(Q.of(db, 10));
    const est = variant === "product" ? a * b : a + b;
    const exact = variant === "product" ? x.mul(y) : x.add(y);
    const ch = choices(seeded(p), { text: String(est) }, [{ text: String(est * 10), tag: "CON_DEC_SCALE" }, { text: t(Q.of(est, 10)), tag: "CON_DEC_SCALE" }, { text: String(variant === "product" ? a + b : a * b), tag: "READ_WRONG_OPERATION" }]);
    return {
      prompt: `Sin calcular exactamente, ¿cuál es la mejor estimación?`, math: m.row(m.num(x), m.op(variant === "product" ? "·" : "+"), m.num(y)), interaction: "choice",
      choices: ch.choices, answer: ch.spec, hints: ["Redondea primero cada número a la unidad más cercana."],
      workedSolution: [...pasos([[`${t(x)} ≈ ${a} y ${t(y)} ≈ ${b}`, "redondea cada número a la unidad"], [`${a} ${variant === "product" ? "·" : "+"} ${b} = ${est}`, "opera con los redondeados"]], String(est)), `Comprobación: valor exacto ${t(exact)}`],
      errorSignatures: ch.sigs, params: { ...p, check: {} }, estimatedSeconds: 15,
    };
  },
});

const misalignSum = (xs: Q[], signs: number[]) => {
  const ms = Math.max(...xs.map(scaleOf));
  const tot = xs.reduce((s, x, i) => s.add(digitsInt(x).mul(q(signs[i]!))), Q.ZERO);
  return tot.div(pow10(ms));
};

defineFamily({
  id: "DEC.add", skillIds: ["DEC.add"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    if (level === 1) { const s = r.int(1, 2); return { xs: [randDec(r, s, 1, 50), randDec(r, s, 1, 50)].map((x) => x.toJSON()) }; }
    if (level === 2) { const [s1, s2] = r.shuffle([1, 2]); return { xs: [randDec(r, s1!, 1, 99), randDec(r, s2!, 1, 99)].map((x) => x.toJSON()) }; }
    return { xs: [randDec(r, r.int(0, 3), 1, 99, false), randDec(r, 3, 0, 20), randDec(r, 1, 0, 50)].map((x) => x.toJSON()) };
  },
  build: (p) => {
    const xs = (p.xs as never[]).map((j) => Q.fromJSON(j));
    const e = xs.slice(1).reduce<E>((acc, x) => add(acc, D(x)), D(xs[0]!));
    return decRes(e, p, [["CON_DEC_ALIGN", misalignSum(xs, xs.map(() => 1))]], "Alinea las comas. Rellena los huecos con ceros: 2,7 = 2,70.", 20);
  },
});

defineFamily({
  id: "DEC.sub", skillIds: ["DEC.sub"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    if (level === 3) return { xs: [q(r.int(2, 20)), randDec(r, 3, 0, 1.99)].map((x) => x.toJSON()) };
    const [s1, s2] = level === 1 ? [1, 1] : r.shuffle([1, 2]);
    return { xs: [randDec(r, s1!, 10, 99), randDec(r, s2!, 1, 9.9)].map((x) => x.toJSON()) };
  },
  build: (p) => {
    const [a, b] = (p.xs as never[]).map((j) => Q.fromJSON(j)) as [Q, Q];
    if (a.cmp(b) <= 0) throw new Reject("neg");
    const e = sub(D(a), D(b));
    const w = misalignSum([a, b], [1, -1]);
    return decRes(e, p, [["CON_DEC_ALIGN", w.sign() > 0 ? w : null]], "Alinea las comas y escribe los ceros que faltan: 10 = 10,000.", 25);
  },
});

defineFamily({
  id: "DEC.scale", skillIds: ["DEC.scale"], levels: [1, 2, 3], variants: ["mul", "div"],
  sample: (r, level) => ({ v: randDec(r, r.int(level === 1 ? 1 : 0, level === 1 ? 2 : 3), 0, 99, false).toJSON(), k: r.int(1, 3) }),
  build: (p, _l, variant) => {
    const v = Q.fromJSON(p.v as never), k = p.k as number;
    if (v.isZero()) throw new Reject("zero");
    const f = pow10(k);
    const e = variant === "mul" ? mul(D(v), N(f)) : div(D(v), N(f));
    const ans = evalE(e);
    return decRes(e, p, [["CON_DEC_SCALE", variant === "mul" ? v.div(f) : v.mul(f)], ["CON_DEC_SCALE", variant === "mul" ? v.mul(pow10(k + 1)) : v.div(pow10(k + 1))], ["CON_DEC_SCALE", k > 1 ? (variant === "mul" ? v.mul(pow10(k - 1)) : v.div(pow10(k - 1))) : null]],
      `${variant === "mul" ? "Multiplicar" : "Dividir"} por ${f} desplaza las cifras ${k} ${plural(k, "posición", "posiciones")} ${variant === "mul" ? "hacia la izquierda (el número crece)" : "hacia la derecha (el número disminuye)"}.`, 10);
    void ans;
  },
});

defineFamily({
  id: "DEC.mul", skillIds: ["DEC.mul"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    if (level === 1) return { a: randDec(r, 1, 1, 20).toJSON(), b: q(r.int(2, 9)).toJSON() };
    if (level === 2) return { a: randDec(r, 1, 1, 9.9).toJSON(), b: randDec(r, 2, 0.1, 0.99).toJSON() };
    return { a: randDec(r, 2, 1, 30).toJSON(), b: randDec(r, 2, 0.1, 9).toJSON() };
  },
  build: (p) => {
    const a = Q.fromJSON(p.a as never), b = Q.fromJSON(p.b as never);
    const e = mul(D(a), D(b));
    const prod = digitsInt(a).mul(digitsInt(b));
    const sa = scaleOf(a), sb = scaleOf(b);
    return {
      ...decRes(e, p, [["CON_DEC_SCALE", prod.div(pow10(Math.max(sa, sb)))], ["CON_DEC_SCALE", sa + sb > 1 ? prod.div(pow10(sa + sb - 1)) : null], ["CON_DEC_SCALE", prod.div(pow10(sa + sb + 1))]],
        "Multiplica como si fueran números enteros y luego cuenta las cifras decimales de los dos factores.", 40),
      workedSolution: pasos([[`${digitsInt(a).n} · ${digitsInt(b).n} = ${prod.n}`, "multiplica sin comas"], [`${sa} + ${sb} = ${sa + sb} ${plural(sa + sb, "cifra decimal", "cifras decimales")}`, "cuenta las cifras decimales de los dos factores"], `${t(a)} · ${t(b)} = ${t(a.mul(b))}`], t(a.mul(b))),
    };
  },
});

defineFamily({
  id: "DEC.divint", skillIds: ["DEC.divint"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ qt: randDec(r, r.int(1, level === 1 ? 2 : 3), 0.1, level === 1 ? 20 : 50).toJSON(), d: level === 1 ? r.int(2, 9) : r.int(2, 25) }),
  build: (p) => {
    const qt = Q.fromJSON(p.qt as never), d = p.d as number;
    const a = qt.mul(q(d));
    if (scaleOf(a) > 3) throw new Reject("dividend scale");
    const e = div(D(a), N(d));
    return decRes(e, p, [["CON_DEC_SCALE", qt.mul(q(10))], ["CON_DEC_SCALE", qt.div(q(10))]], "Divide como siempre; pon la coma en el cociente cuando llegues a la coma del dividendo. Añade ceros si hace falta.", 50);
  },
});

defineFamily({
  id: "DEC.divdec", skillIds: ["DEC.divdec"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ b: randDec(r, r.int(1, 2), 0.02, level === 1 ? 0.9 : 9).toJSON(), qt: (level === 1 ? q(r.int(2, 90)) : randDec(r, 1, 1, 99)).toJSON() }),
  build: (p) => {
    const b = Q.fromJSON(p.b as never), qt = Q.fromJSON(p.qt as never);
    const a = b.mul(qt);
    if (scaleOf(a) > 3) throw new Reject("scale");
    const sb = scaleOf(b);
    const e = div(D(a), D(b));
    return {
      ...decRes(e, p, [["CON_DEC_SCALE", qt.div(pow10(sb))], ["CON_DEC_SCALE", qt.mul(pow10(sb))]], `Multiplica los dos números por ${pow10(sb)} para dividir entre un número entero.`, 50),
      workedSolution: [...pasos([[`${t(a.mul(pow10(sb)))} : ${t(b.mul(pow10(sb)))}`, `multiplica los dos números por ${pow10(sb)}`], `${t(a.mul(pow10(sb)))} : ${t(b.mul(pow10(sb)))} = ${t(qt)}`], t(qt)), `Comprobación: ${t(qt)} · ${t(b)} = ${t(a)}`],
    };
  },
});

defineFamily({
  id: "DEC.mixed", skillIds: ["DEC.mixed"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r) => ({ a: randDec(r, 1, 2, 9).toJSON(), b: randDec(r, 1, 0.1, 2).toJSON(), c: randDec(r, 1, 0.1, 2).toJSON(), d: randDec(r, 1, 0.1, 0.9).toJSON() }),
  build: (p, level) => {
    const [a, b, cc, d] = (["a", "b", "c", "d"] as const).map((k) => Q.fromJSON(p[k])) as [Q, Q, Q, Q];
    const e = level === 1 ? add(D(a), mul(D(b), D(d))) : sub(D(a), mul(par(add(D(b), D(cc))), D(d)));
    const wrong = level === 1 ? a.add(b).mul(d) : a.sub(b.add(cc)).mul(d);
    if (evalE(e).sign() < 0) throw new Reject("neg");
    return decRes(e, p, [["CON_PRECEDENCE", wrong]], "Primero los paréntesis, después ·, y al final + y −.", 60);
  },
});

defineFamily({
  id: "DEC.convert", skillIds: ["DEC.convert"], levels: [1, 2, 3], variants: ["standard"], minDistinct: 9,
  sample: (r, level) => ({ v: randDec(r, level, 0.01, level === 3 ? 9.99 : 0.99).toJSON() }),
  build: (p) => {
    const v = Q.fromJSON(p.v as never);
    const k = scaleOf(v), raw = digitsInt(v).n, den = 10n ** BigInt(k);
    return {
      prompt: `Escribe ${t(v)} como fracción irreducible.`, interaction: "fraction", answer: numSpec(v, "reducedFraction"), answerFormat: "fracción irreducible",
      hints: [`${t(v)} = ${raw}/${den}. Ahora simplifica.`], workedSolution: pasos([[`${t(v)} = ${raw}/${den}`, "lee las cifras decimales como numerador"], [`m.c.d.(${raw}, ${den}) = ${gcd(raw, den)}`, "para simplificar"]], `${v}`),
      errorSignatures: sigs(v, [["CON_DEC_SCALE", Q.of(raw, den * 10n)], ["CON_DEC_SCALE", Q.of(raw, den / 10n || 1n)]]), params: { ...p, check: { answer: `${raw}/${den}` } }, estimatedSeconds: 25,
    };
  },
});

const TERMINATING = [2, 4, 5, 8, 10, 20, 25, 40, 50];

defineFamily({
  id: "DEC.fromfrac", skillIds: ["DEC.fromfrac"], levels: [1, 2, 3], variants: ["standard"], minDistinct: 12,
  sample: (r, level) => { const b = r.pick(level === 1 ? [2, 4, 5, 10] : TERMINATING); return { a: r.int(1, level === 3 ? 3 * b : b - 1), b }; },
  build: ({ a, b }) => {
    const v = Q.of(a, b);
    if (v.d === 1n) throw new Reject("integer");
    const k = scaleOf(v), mult = Number(10n ** BigInt(k) / v.d);
    return {
      prompt: `Escribe la fracción como número decimal.`, math: m.frac(a, b), interaction: "number", answer: numSpec(v, "decimal"),
      hints: [`Busca una fracción equivalente con denominador 10, 100 o 1000, o divide ${a} : ${b}.`],
      workedSolution: pasos([[`${v.n}/${v.d} = ${Number(v.n) * mult}/${10 ** k}`, "fracción equivalente con denominador 10, 100 o 1000"], `${Number(v.n) * mult}/${10 ** k} = ${t(v)}`], t(v)), errorSignatures: sigs(v, [["CON_DEC_SCALE", Q.of(Number(v.n) * mult, 10 ** (k + 1))]]),
      params: { a, b, check: { answer: `${a}/${b}` } }, estimatedSeconds: 20,
    };
  },
});

const ITEMS: [string, string][] = [["cuaderno", "cuadernos"], ["bolígrafo", "bolígrafos"], ["regla", "reglas"], ["botella de agua", "botellas de agua"], ["bocadillo", "bocadillos"], ["goma", "gomas"]];

defineFamily({
  id: "DEC.money", skillIds: ["DEC.money"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ i1: r.int(0, ITEMS.length - 1), i2: r.int(0, ITEMS.length - 1), n1: r.int(2, 6), n2: r.int(2, 4), p1: randDec(r, 2, 0.5, 4.95).toJSON(), p2: randDec(r, 1, 0.5, 3).toJSON(), note: r.pick([10, 20, 50]), level }),
  build: (p, level) => {
    const p1 = Q.fromJSON(p.p1 as never), p2 = Q.fromJSON(p.p2 as never);
    const { n1, n2, note } = p as { n1: number; n2: number; note: number };
    const [s1, pl1] = ITEMS[p.i1 as number]!, [, pl2] = ITEMS[(p.i2 as number) === (p.i1 as number) ? ((p.i1 as number) + 1) % ITEMS.length : (p.i2 as number)]!;
    void s1;
    const sub1 = p1.mul(q(n1)), sub2 = p2.mul(q(n2));
    const total = level === 1 ? sub1 : sub1.add(sub2);
    if (level === 3 && total.cmp(q(note)) >= 0) throw new Reject("note");
    const ans = level === 3 ? q(note).sub(total) : total;
    const prompt = level === 1
      ? `Compras ${n1} ${pl1} a ${t(p1)} € la unidad. ¿Cuánto pagas en total?`
      : level === 2
        ? `Compras ${n1} ${pl1} a ${t(p1)} € la unidad y ${n2} ${pl2} a ${t(p2)} € la unidad. ¿Cuánto pagas en total?`
        : `Compras ${n1} ${pl1} a ${t(p1)} € la unidad y ${n2} ${pl2} a ${t(p2)} € la unidad. Pagas con un billete de ${note} €. ¿Cuánto te devuelven?`;
    return {
      prompt, interaction: "number", unit: "€", answer: numSpec(ans, "decimal", "€"),
      hints: ["Calcula primero cada subtotal: cantidad · precio."],
      workedSolution: [...pasos([[`${n1} · ${t(p1)} = ${t(sub1)} €`, "subtotal"], ...(level >= 2 ? [[`${n2} · ${t(p2)} = ${t(sub2)} €`, "subtotal"] as [string, string], [`${t(sub1)} + ${t(sub2)} = ${t(total)} €`, "total"] as [string, string]] : []), ...(level === 3 ? [[`${note} − ${t(total)} = ${t(ans)} €`, "lo que pagas menos el total"] as [string, string]] : [])], `${t(ans)} €`), ...(level === 3 ? [`Comprobación: ${t(total)} + ${t(ans)} = ${note}`] : [])],
      errorSignatures: sigs(ans, [["CON_DEC_ALIGN", level === 3 ? misalignSum([q(note), total], [1, -1]) : null], ["COM_MISSING_STEP", level === 3 ? total : level === 2 ? sub1 : null]]),
      params: { ...p, check: { answer: level === 1 ? `${c(p1)}*${n1}` : level === 2 ? `${c(p1)}*${n1}+${c(p2)}*${n2}` : `${note}-(${c(p1)}*${n1}+${c(p2)}*${n2})` } }, estimatedSeconds: 60,
    };
  },
});

void plural;
