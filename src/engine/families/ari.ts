import { defineFamily, type Generated } from "../registry";
import type { ErrorTag } from "../types";
import { Q, q, m, numSpec, sigs, c, t, pasos, Reject, type MathNode } from "./helpers";
import { ARI_TARGET_SECONDS } from "@/curriculum/arithmetic";

/** Fast mental arithmetic ("Cálculo rápido"). Prompts are short; the maths lives in `math`. */

type Wrong = [ErrorTag, Q | null][];

function done(o: { math: MathNode; prompt?: string; ans: Q; hint: string; hints?: string[]; lines: (string | [string, string])[]; result: string; wrong: Wrong; check: string; params: Record<string, unknown>; skill: string }): Generated {
  return {
    prompt: o.prompt ?? "Calcula mentalmente.", math: o.math, interaction: "number", answer: numSpec(o.ans, o.ans.isInteger() ? "integer" : "decimal"),
    hints: o.hints ?? [o.hint], workedSolution: pasos(o.lines, o.result), errorSignatures: sigs(o.ans, o.wrong),
    params: { ...o.params, check: { answer: o.check } }, estimatedSeconds: ARI_TARGET_SECONDS[o.skill] ?? 6,
  };
}

const { op } = m;
const times = op("·"), colon = op(":"), eq = op("=");
const flipRow = (flip: unknown, a: number | Q, b: number | Q) => (flip ? m.row(b, times, a) : m.row(a, times, b));

// ---------------------------------------------------------------- tables
defineFamily({
  id: "ARI.tables", skillIds: ["ARI.tables"], levels: [1, 2, 3], variants: ["product", "divide", "missing"], minDistinct: 30,
  sample: (r, level) => {
    if (level === 1) return { a: r.int(2, 9), b: r.int(2, 9) };
    if (level === 2) return { a: r.int(2, 12), b: r.int(2, 12) };
    const hard = [6, 7, 8, 9, 11, 12];
    return { a: r.pick(hard), b: r.chance(0.7) ? r.pick(hard) : r.int(2, 12) };
  },
  build: ({ a, b }: { a: number; b: number }, _l, variant) => {
    const p = a * b;
    const base = { a, b, skill: "ARI.tables" };
    if (variant === "divide") {
      return done({
        ...base, math: m.row(p, colon, a), ans: q(b), hint: `Piensa: ${a} · ? = ${p}`,
        lines: [[`${a} · ${b} = ${p}`, "la tabla del " + a]], result: `${p} : ${a} = ${b}`,
        wrong: [["CAL_ARITHMETIC", q(b + 1)], ["CAL_ARITHMETIC", q(b - 1)], ["READ_WRONG_OPERATION", q(p - a)]], check: `${p}/${a}`, params: { a, b },
      });
    }
    if (variant === "missing") {
      return done({
        ...base, prompt: "Halla el número que falta.", math: m.row(a, times, m.blank(), eq, p), ans: q(b), hint: `¿Cuántas veces ${a} da ${p}?`,
        lines: [[`${p} : ${a} = ${b}`, "divide para hallar el factor"]], result: `${a} · ${b} = ${p}`,
        wrong: [["CAL_ARITHMETIC", q(b + 1)], ["CAL_ARITHMETIC", q(b - 1)], ["READ_WRONG_OPERATION", q(p - a)]], check: `${p}/${a}`, params: { a, b },
      });
    }
    return done({
      ...base, math: m.row(a, times, b), ans: q(p), hint: `Sube por la tabla del ${a}.`,
      lines: [[`${a} · ${b} = ${p}`, "la tabla del " + a]], result: `${a} · ${b} = ${p}`,
      wrong: [["CAL_ARITHMETIC", q(p + b)], ["CAL_ARITHMETIC", q(p - b)], ["CAL_ARITHMETIC", q(p + a)], ["CAL_ARITHMETIC", q(p - a)], ["READ_WRONG_OPERATION", q(a + b)]],
      check: `${a}*${b}`, params: { a, b },
    });
  },
});

// ---------------------------------------------------------------- 2-3 digits · 1 digit
defineFamily({
  id: "ARI.mul21", skillIds: ["ARI.mul21"], levels: [1, 2, 3], variants: ["digit-last", "digit-first"], minDistinct: 40,
  sample: (r, level) => {
    const a = level === 1 ? r.int(12, 49) : level === 2 ? r.int(13, 99) : r.int(101, 499);
    const b = level === 1 ? r.int(2, 5) : r.int(3, 9);
    return { a, b };
  },
  build: ({ a, b }: { a: number; b: number }, _l, variant) => {
    if (a % 10 === 0) throw new Reject("round");
    const parts = [Math.floor(a / 100) * 100, Math.floor((a % 100) / 10) * 10, a % 10].filter((x) => x > 0);
    const prods = parts.map((x) => x * b);
    const p = a * b;
    const ones = a % 10;
    const noCarry = a - ones === 0 ? null : Math.floor(a / 10) * 10 * b + ((ones * b) % 10);
    const noZero = parts.length > 1 ? (parts[0]! / 10) * b + prods.slice(1).reduce((s, x) => s + x, 0) : null;
    return done({
      skill: "ARI.mul21", math: variant === "digit-first" ? m.row(b, times, a) : m.row(a, times, b), ans: q(p),
      hint: `Descompón el ${a}: ${parts.join(" + ")}.`,
      lines: [[`${a} · ${b} = ${parts.map((x) => `${x} · ${b}`).join(" + ")}`, `descompón el ${a}`], `= ${prods.join(" + ")}`, `= ${p}`], result: `${a} · ${b} = ${p}`,
      wrong: [["CAL_ARITHMETIC", ones * b >= 10 ? q(noCarry!) : null], ["CAL_ARITHMETIC", q(p + 10)], ["CAL_ARITHMETIC", q(p - 10)], ["CAL_ARITHMETIC", noZero === null ? null : q(noZero)]],
      check: `${a}*${b}`, params: { a, b },
    });
  },
});

// ---------------------------------------------------------------- exact division
defineFamily({
  id: "ARI.div", skillIds: ["ARI.div"], levels: [1, 2, 3], variants: ["quotient", "missing"], minDistinct: 40,
  sample: (r, level) => {
    if (level === 1) { const d = r.int(2, 5); return { d, qt: r.int(12, Math.floor(99 / d)) }; }
    if (level === 2) { const d = r.int(3, 9); return { d, qt: r.int(20, Math.floor(999 / d)) }; }
    return { d: r.int(3, 9), qt: r.int(101, 300) };
  },
  build: ({ d, qt }: { d: number; qt: number }, _l, variant) => {
    const n = d * qt;
    const qh = qt - (qt % 10), ql = qt % 10;
    if (ql === 0) throw new Reject("round quotient");
    const lines: (string | [string, string])[] = [
      [`${n} = ${d * qh} + ${d * ql}`, `descompón el ${n} en múltiplos de ${d}`],
      `${d * qh} : ${d} = ${qh}`, `${d * ql} : ${d} = ${ql}`, `${qh} + ${ql} = ${qt}`,
    ];
    if (variant === "missing") {
      return done({
        skill: "ARI.div", prompt: "Halla el número que falta.", math: m.row(m.blank(), colon, d, eq, qt), ans: q(n), hint: `¿Qué número entre ${d} da ${qt}? Multiplica.`,
        lines: [[`${qt} · ${d} = ${n}`, "la división se deshace multiplicando"]], result: `${n} : ${d} = ${qt}`,
        wrong: [["CAL_ARITHMETIC", q(n + d)], ["CAL_ARITHMETIC", q(n - d)], ["READ_WRONG_OPERATION", q(qt + d)]], check: `${qt}*${d}`, params: { d, qt },
      });
    }
    return done({
      skill: "ARI.div", math: m.row(n, colon, d), ans: q(qt), hint: `Parte el ${n}: ${d * qh} + ${d * ql}.`, lines, result: `${n} : ${d} = ${qt}`,
      wrong: [["CAL_ARITHMETIC", q(qt + 1)], ["CAL_ARITHMETIC", q(qt - 1)], ["CAL_ARITHMETIC", q(qt + 10)], ["CAL_ARITHMETIC", q(qt - 10)]], check: `${n}/${d}`, params: { d, qt },
    });
  },
});

// ---------------------------------------------------------------- scale by 10, 100, 1000
defineFamily({
  id: "ARI.scale", skillIds: ["ARI.scale"], levels: [1, 2, 3], variants: ["mul", "div"], minDistinct: 40,
  sample: (r, level, variant) => {
    const k = level === 3 ? r.int(2, 3) : level === 2 ? r.int(1, 2) : r.int(1, 3);
    // L1: whole numbers only (dividends are a multiple of the divisor); L2: one decimal place / whole numbers; L3: up to 3 decimal places
    if (level === 1) return { a: r.int(2, 99), s: 0, k, up: variant === "div" ? k : 0 };
    if (level === 2) return variant === "mul" ? { a: r.int(11, 99), s: 1, k, up: 0 } : { a: r.int(11, 999), s: 0, k, up: 0 };
    return { a: r.int(101, 999), s: r.int(1, 3), k, up: 0 };
  },
  build: ({ a, s, k, up }: { a: number; s: number; k: number; up: number }, _l, variant) => {
    if (a % 10 === 0) throw new Reject("trailing zero");
    const v = Q.of(a * 10 ** up, 10 ** s);
    const f = Q.of(10 ** k);
    const mul = variant === "mul";
    const ans = mul ? v.mul(f) : v.div(f);
    const scale = ans.decimalScale();
    if (scale === null || scale > 5) throw new Reject("scale");
    const dir = mul ? "derecha" : "izquierda";
    const ten = Q.of(10);
    const wrong: Wrong = [
      ["CON_DEC_SCALE", mul ? v.div(f) : v.mul(f)],
      ["CON_DEC_SCALE", mul ? ans.mul(ten) : ans.div(ten)],
      ["CON_DEC_SCALE", mul ? ans.div(ten) : ans.mul(ten)],
    ];
    const sign = mul ? "·" : ":";
    return done({
      skill: "ARI.scale", math: m.row(v, mul ? times : colon, 10 ** k), ans, hint: `${mul ? "Multiplicar" : "Dividir"} por ${10 ** k}: la coma se mueve ${k} ${k === 1 ? "lugar" : "lugares"} a la ${dir}.`,
      lines: [[`${t(v)} ${sign} ${10 ** k}`, `${k} ${k === 1 ? "cero" : "ceros"}: la coma salta ${k} ${k === 1 ? "lugar" : "lugares"} a la ${dir}`]], result: `${t(v)} ${sign} ${10 ** k} = ${t(ans)}`,
      wrong, check: `${c(v)}${mul ? "*" : "/"}${10 ** k}`, params: { a, s, k, up },
    });
  },
});

// ---------------------------------------------------------------- doubles and halves
defineFamily({
  id: "ARI.double", skillIds: ["ARI.double"], levels: [1, 2, 3], variants: ["double", "half"], minDistinct: 40,
  sample: (r, level, variant) => {
    if (level === 1) return { a: variant === "half" ? 2 * r.int(6, 99) : r.int(11, 99), s: 0 };
    if (level === 2) return { a: variant === "half" ? r.int(11, 199) : r.int(101, 499), s: 0 };
    return { a: variant === "half" ? r.int(11, 399) : r.int(11, 199), s: 1 };
  },
  build: ({ a, s }: { a: number; s: number }, _l, variant) => {
    if (a % 10 === 0) throw new Reject("round");
    const v = Q.of(a, 10 ** s);
    const dbl = variant === "double";
    const ans = dbl ? v.mul(Q.of(2)) : v.div(Q.of(2));
    const whole = s === 0 ? Q.of(a - (a % 10)) : Q.of(Math.floor(a / 10));
    const rest = v.sub(whole);
    const f = (x: Q) => (dbl ? x.mul(Q.of(2)) : x.div(Q.of(2)));
    const word = dbl ? "el doble" : "la mitad";
    const how = s === 0 ? "separa decenas y unidades" : "separa la parte entera y la decimal";
    const lines: (string | [string, string])[] = [
      [`${t(v)} = ${t(whole)} + ${t(rest)}`, how],
      `${dbl ? "2 ·" : "mitad de"} ${t(whole)} = ${t(f(whole))}  y  ${dbl ? "2 ·" : "mitad de"} ${t(rest)} = ${t(f(rest))}`,
      `${t(f(whole))} + ${t(f(rest))} = ${t(ans)}`,
    ];
    const wrong: Wrong = dbl
      ? [["READ_WRONG_OPERATION", v.div(Q.of(2))], ["READ_WRONG_OPERATION", v.add(Q.of(2))], ["CAL_ARITHMETIC", ans.add(Q.of(10))], ["CAL_ARITHMETIC", ans.sub(Q.of(10))]]
      : [["READ_WRONG_OPERATION", v.mul(Q.of(2))], ["READ_WRONG_OPERATION", v.sub(Q.of(2))], ["CAL_ARITHMETIC", s === 0 && a % 2 === 1 ? q((a - 1) / 2) : null], ["CAL_ARITHMETIC", ans.add(Q.of(10))]];
    return done({
      skill: "ARI.double", prompt: `Calcula mentalmente ${word}.`, math: m.num(v), ans, hint: dbl ? "Dobla cada parte y suma." : "Parte el número en dos trozos fáciles de partir por la mitad.",
      lines, result: `${word} de ${t(v)} es ${t(ans)}`, wrong, check: `${c(v)}${dbl ? "*2" : "/2"}`, params: { a, s },
    });
  },
});

// ---------------------------------------------------------------- tricks: ·5, ·25, ·11, ·9, ·4
defineFamily({
  id: "ARI.tricks", skillIds: ["ARI.tricks"], levels: [1, 2, 3], variants: ["five", "twentyfive", "eleven", "nine", "four"], minDistinct: 10,
  sample: (r, level, variant) => {
    const a = level === 3 ? r.int(101, 499) : level === 2 ? r.int(13, 99) : r.int(12, 49);
    const easy = level === 1 && variant === "five" ? 2 * r.int(6, 24) : level === 1 && variant === "twentyfive" ? 4 * r.int(3, 12) : a;
    return { a: easy, flip: r.chance(0.3) };
  },
  build: ({ a, flip }: { a: number; flip: boolean }, level, variant) => {
    if (a % 10 === 0) throw new Reject("round");
    if (variant === "twentyfive" && level === 1 && a % 4 !== 0) throw new Reject("multiple of 4 at L1");
    if (variant === "eleven" && level === 1 && (a % 10) + Math.floor(a / 10) >= 10) throw new Reject("carry at L1");
    const k = { five: 5, twentyfive: 25, eleven: 11, nine: 9, four: 4 }[variant]!;
    const p = a * k;
    const ten = a * 10, hun = a * 100;
    let lines: (string | [string, string])[];
    let hint: string;
    let wrong: Wrong;
    switch (variant) {
      case "five":
        hint = `${a} · 5 = ${a} · 10 : 2`;
        lines = [[`${a} · 10 = ${ten}`, "multiplicar por 5 es multiplicar por 10 y dividir entre 2"], `${ten} : 2 = ${p}`];
        wrong = [["CAL_ARITHMETIC", q(ten)], ["CAL_ARITHMETIC", q(p + 10)], ["CAL_ARITHMETIC", q(p - 10)]];
        break;
      case "twentyfive":
        hint = `${a} · 25 = ${a} · 100 : 4`;
        lines = [[`${a} · 100 = ${hun}`, "multiplicar por 25 es multiplicar por 100 y dividir entre 4"], `${hun} : 4 = ${p}`];
        wrong = [["CAL_ARITHMETIC", q(hun)], ["CAL_ARITHMETIC", q(hun / 2)], ["CAL_ARITHMETIC", q(p + 25)]];
        break;
      case "eleven":
        hint = `${a} · 11 = ${a} · 10 + ${a}`;
        lines = [[`${a} · 10 = ${ten}`, "multiplicar por 11 es multiplicar por 10 y sumar el número"], `${ten} + ${a} = ${p}`];
        wrong = [["READ_WRONG_OPERATION", q(ten - a)], ["CAL_ARITHMETIC", q(ten)], ["CAL_ARITHMETIC", q(p + 10)]];
        break;
      case "nine":
        hint = `${a} · 9 = ${a} · 10 − ${a}`;
        lines = [[`${a} · 10 = ${ten}`, "multiplicar por 9 es multiplicar por 10 y restar el número"], `${ten} − ${a} = ${p}`];
        wrong = [["READ_WRONG_OPERATION", q(ten + a)], ["CAL_ARITHMETIC", q(ten)], ["CAL_ARITHMETIC", q(p + 10)]];
        break;
      default:
        hint = `${a} · 4 = el doble del doble de ${a}`;
        lines = [[`2 · ${a} = ${2 * a}`, "multiplicar por 4 es doblar dos veces"], `2 · ${2 * a} = ${p}`];
        wrong = [["CAL_ARITHMETIC", q(2 * a)], ["CAL_ARITHMETIC", q(p + 10)], ["CAL_ARITHMETIC", q(p - 10)]];
    }
    return done({ skill: "ARI.tricks", math: flipRow(flip, a, k), ans: q(p), hint, lines, result: `${a} · ${k} = ${p}`, wrong, check: `${a}*${k}`, params: { a, flip } });
  },
});

// ---------------------------------------------------------------- squares and roots
defineFamily({
  id: "ARI.squares", skillIds: ["ARI.squares"], levels: [1, 2, 3], variants: ["square", "root"], minDistinct: 9,
  sample: (r, level) => ({ n: level === 1 ? r.int(2, 10) : level === 2 ? r.int(2, 12) : r.chance(0.7) ? r.int(11, 15) : r.int(4, 10) }),
  build: ({ n }: { n: number }, _l, variant) => {
    const sq = n * n;
    if (variant === "root") {
      return done({
        skill: "ARI.squares", prompt: "Calcula.", math: m.sqrt(sq), ans: q(n), hint: `¿Qué número multiplicado por sí mismo da ${sq}?`,
        lines: [[`${n} · ${n} = ${sq}`, "busca el número que al cuadrado da el radicando"]], result: `√${sq} = ${n}`,
        wrong: [["READ_WRONG_OPERATION", q(sq, 2)], ["CAL_ARITHMETIC", q(n + 1)], ["CAL_ARITHMETIC", q(n - 1)]], check: `${sq}/${n}`, params: { n },
      });
    }
    return done({
      skill: "ARI.squares", prompt: "Calcula.", math: m.pow(n, 2), ans: q(sq), hint: `${n}² = ${n} · ${n}`,
      lines: [[`${n}² = ${n} · ${n}`, "elevar al cuadrado es multiplicar el número por sí mismo"], `${n} · ${n} = ${sq}`], result: `${n}² = ${sq}`,
      wrong: [["READ_WRONG_OPERATION", q(2 * n)], ["CAL_ARITHMETIC", q((n + 1) ** 2)], ["CAL_ARITHMETIC", q((n - 1) ** 2)]], check: `${n}*${n}`, params: { n },
    });
  },
});

// ---------------------------------------------------------------- signed · and :
const sgnTxt = (x: number) => `(${x < 0 ? "−" : "+"}${Math.abs(x)})`;
const sgn = (x: number): MathNode => m.paren(m.row(m.op(x < 0 ? "−" : "+"), Math.abs(x)));
defineFamily({
  id: "ARI.signs", skillIds: ["ARI.signs"], levels: [1, 2, 3], variants: ["mul", "div"], minDistinct: 40,
  sample: (r, level) => {
    const hi = level === 1 ? 9 : 12;
    const s = () => (r.chance(0.5) ? -1 : 1);
    return { a: s() * r.int(2, hi), b: s() * r.int(level === 3 ? 6 : 2, hi) };
  },
  build: ({ a, b }: { a: number; b: number }, _l, variant) => {
    const neg = (a < 0) !== (b < 0);
    const rule = neg ? "signos distintos: el resultado es negativo" : "signos iguales: el resultado es positivo";
    const [A, B] = [Math.abs(a), Math.abs(b)];
    if (variant === "div") {
      const n = a * b; // dividend; divisor a; quotient b
      return done({
        skill: "ARI.signs", math: m.row(sgn(n), colon, sgn(a)), ans: q(b), hint: "Primero el signo, después los números.",
        lines: [[`${rule}`, "regla de los signos"], `${A * B} : ${A} = ${B}`], result: `${sgnTxt(n)} : ${sgnTxt(a)} = ${t(b)}`,
        wrong: [["CON_SIGN", q(-b)]], check: `${c(n)}/${c(a)}`, params: { a, b },
      });
    }
    const p = a * b;
    return done({
      skill: "ARI.signs", math: m.row(sgn(a), times, sgn(b)), ans: q(p), hint: "Primero el signo, después los números.",
      lines: [[`${rule}`, "regla de los signos"], `${A} · ${B} = ${A * B}`], result: `${sgnTxt(a)} · ${sgnTxt(b)} = ${t(p)}`,
      wrong: [["CON_SIGN", q(-p)]], check: `${c(a)}*${c(b)}`, params: { a, b },
    });
  },
});

// ---------------------------------------------------------------- + and − with carrying
const digitsOf = (x: number, len: number) => String(x).padStart(len, "0").split("").map(Number);
defineFamily({
  id: "ARI.addsub", skillIds: ["ARI.addsub"], levels: [1, 2, 3], variants: ["add", "sub"], minDistinct: 40,
  sample: (r, level) => (level === 1 ? { a: r.int(21, 99), b: r.int(12, 89) } : level === 2 ? { a: r.int(101, 999), b: r.int(12, 99) } : { a: r.int(201, 999), b: r.int(101, 899) }),
  build: ({ a, b }: { a: number; b: number }, _l, variant) => {
    const add = variant === "add";
    const [x, y] = add ? [a, b] : a >= b ? [a, b] : [b, a];
    if (x === y) throw new Reject("zero");
    const len = Math.max(String(x).length, String(y).length);
    const dx = digitsOf(x, len), dy = digitsOf(y, len);
    // require at least one real carry / borrow
    const carries = dx.some((d, i) => (add ? d + dy[i]! >= 10 : d < dy[i]!));
    if (!carries) throw new Reject("no carry");
    const ans = add ? x + y : x - y;
    const noCarry = Number(dx.map((d, i) => (add ? (d + dy[i]!) % 10 : Math.abs(d - dy[i]!))).join(""));
    const small = y % 100 === y ? y : y - (y % 10); // tens part kept in the first step
    const unit = y - small;
    const o = add ? "+" : "−";
    const lines: (string | [string, string])[] = unit === 0 || small === 0
      ? [`${x} ${o} ${y} = ${ans}`]
      : [[`${x} ${o} ${small} = ${add ? x + small : x - small}`, add ? "primero las centenas y decenas" : "primero resta las centenas y decenas"], `${add ? x + small : x - small} ${o} ${unit} = ${ans}`];
    const hint = unit === 0 || small === 0 ? "Trabaja de derecha a izquierda y no olvides la llevada." : `Divide el ${y} en ${small} + ${unit} y ${add ? "suma" : "resta"} por partes.`;
    return done({
      skill: "ARI.addsub", math: m.row(x, op(add ? "+" : "−"), y), ans: q(ans), hint, lines, result: `${x} ${o} ${y} = ${ans}`,
      wrong: [["CAL_ARITHMETIC", q(noCarry)], ["CAL_ARITHMETIC", q(ans + 10)], ["CAL_ARITHMETIC", q(ans - 10)], ["READ_WRONG_OPERATION", q(add ? x - y : x + y)]],
      check: `${x}${add ? "+" : "-"}${y}`, params: { a: x, b: y },
    });
  },
});

// ---------------------------------------------------------------- short mixed chains
defineFamily({
  id: "ARI.mixed", skillIds: ["ARI.mixed"], levels: [1, 2, 3], variants: ["mul", "div"], minDistinct: 40,
  sample: (r, level) => {
    const hi = level === 1 ? 9 : 12;
    return {
      x: level === 3 ? r.int(11, 49) : r.int(2, hi), y: r.int(2, level === 3 ? 9 : hi),
      cv: r.int(level === 1 ? 5 : 8, level === 1 ? 20 : level === 2 ? 60 : 99), plus: r.chance(0.5), first: r.chance(0.35),
    };
  },
  build: ({ x, y, cv, plus, first }: { x: number; y: number; cv: number; plus: boolean; first: boolean }, _l, variant) => {
    const mul = variant === "mul";
    // a · b  or  a : b  (quotient x, divisor y)
    const a = mul ? x : x * y, b = y;
    const core = mul ? a * b : x;
    if (plus ? false : first ? cv < core : core < cv) throw new Reject("negative");
    const res = first ? (plus ? cv + core : cv - core) : plus ? core + cv : core - cv;
    const o = plus ? "+" : "−";
    const sign = mul ? "·" : ":";
    const coreTxt = `${a} ${sign} ${b}`;
    const expr = first ? `${cv} ${o} ${coreTxt}` : `${coreTxt} ${o} ${cv}`;
    const math = first ? m.row(cv, op(o), a, mul ? times : colon, b) : m.row(a, mul ? times : colon, b, op(o), cv);
    const ltr = Q.of(plus ? cv + a : cv - a).mul(mul ? Q.of(b) : Q.of(1, b));
    const wrong: Wrong = first
      ? [["CON_PRECEDENCE", ltr], ["CAL_ARITHMETIC", q(res + 10)], ["CAL_ARITHMETIC", q(res - 10)]]
      : [["READ_WRONG_OPERATION", q(plus ? core - cv : core + cv)], ["CAL_ARITHMETIC", q(res + 10)], ["CAL_ARITHMETIC", q(res - 10)]];
    const word = mul ? "multiplicación" : "división";
    return done({
      skill: "ARI.mixed", math, ans: q(res), hint: `Primero la ${word}.`,
      lines: [[`${coreTxt} = ${core}`, `primero la ${word}`], first ? `${cv} ${o} ${core} = ${res}` : `${core} ${o} ${cv} = ${res}`], result: `${expr} = ${res}`,
      wrong, check: first ? `${cv}${plus ? "+" : "-"}${a}${mul ? "*" : "/"}${b}` : `${a}${mul ? "*" : "/"}${b}${plus ? "+" : "-"}${cv}`, params: { x, y, cv, plus, first },
    });
  },
});
