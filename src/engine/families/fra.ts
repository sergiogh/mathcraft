import { defineFamily, Reject } from "../registry";
import type { Rng } from "../prng";
import { lcm, lcmN, gcd } from "@/math/numtheory";
import { Q, q, m, numSpec, sigs, c, t, pasos, seeded } from "./helpers";
import type { GeneratedPart } from "../registry";
import { F, N, add, sub, mul, div, pow, par, chain, check, evalE, render, solucion, type BinOp, type E } from "./tree";

const IRR = "fracción irreducible";
const fracAnswer = (e: E, params: Record<string, unknown>, wrong: [Parameters<typeof sigs>[1][number][0], Q | null | (() => Q)][], hint: string, secs = 30, prompt = "Calcula y simplifica el resultado.") => {
  const ans = evalE(e);
  return {
    prompt, math: render(e), interaction: "fraction" as const, answer: numSpec(ans, "reducedFraction"), answerFormat: IRR,
    hints: [hint], workedSolution: solucion(e), errorSignatures: sigs(ans, wrong), params: { ...params, check: { answer: check(e) } }, estimatedSeconds: secs,
  };
};

/** Plain fraction text: "−5/12", or just the integer. */
const fq = (v: Q): string => `${v.n < 0n ? "−" : ""}${v.n < 0n ? -v.n : v.n}${v.d === 1n ? "" : "/" + v.d}`;
const fr = (n: number, d: number) => `${n < 0 ? "−" : ""}${Math.abs(n)}/${d}`;
const sup = (e: number) => String(e).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join("");

/** Random proper-ish fraction a/b with b in [2, maxDen], a in [1, b-1], irreducible. */
function frac(r: Rng, maxDen: number, minDen = 2): [number, number] {
  for (let i = 0; i < 50; i++) {
    const b = r.int(minDen, maxDen), a = r.int(1, b - 1);
    if (gcd(BigInt(a), BigInt(b)) === 1n) return [a, b];
  }
  throw new Reject("frac");
}

defineFamily({
  id: "FRA.parts", skillIds: ["FRA.parts"], levels: [1, 2, 3], variants: ["shaded", "unshaded"],
  sample: (r, level) => {
    const parts = r.int(3, 12), k = level === 3 ? r.int(2, 3) : 1;
    return { parts: parts * k > 16 ? parts : parts * k, shaded: r.int(1, (parts * k > 16 ? parts : parts * k) - 1) };
  },
  build: ({ parts, shaded }, level, variant) => {
    const target = variant === "unshaded" ? parts - shaded : shaded;
    const ans = Q.of(target, parts);
    const req = level === 3 ? "reducedFraction" : "any";
    return {
      prompt: `La barra está dividida en ${parts} partes iguales y ${shaded} ${shaded === 1 ? "está sombreada" : "están sombreadas"}. ¿Qué fracción ${variant === "unshaded" ? "no está sombreada" : "está sombreada"}?${level === 3 ? " Escríbela como fracción irreducible." : ""}`,
      visual: { kind: "bar", parts, shaded }, interaction: "fraction", answer: numSpec(ans, req), answerFormat: level === 3 ? IRR : undefined,
      hints: ["Denominador: cuántas partes iguales hay en total. Numerador: cuántas partes cuentas."],
      workedSolution: pasos([`${target} de ${parts} partes iguales = ${target}/${parts}`, ...(ans.d !== BigInt(parts) ? [[`${target}/${parts} = ${fq(ans)}`, "se simplifica"] as [string, string]] : [])], fq(ans)),
      errorSignatures: sigs(ans, [["READ_WRONG_DATA", Q.of(parts, target || 1)], ["READ_WRONG_DATA", variant === "unshaded" ? Q.of(shaded, parts) : Q.of(parts - shaded, parts)]]),
      params: { parts, shaded, check: { answer: `${target}/${parts}` } }, estimatedSeconds: 10,
    };
  },
});

defineFamily({
  id: "FRA.equiv", skillIds: ["FRA.equiv"], levels: [1, 2, 3], variants: ["numerator", "denominator"],
  sample: (r, level) => { const [a, b] = frac(r, level === 1 ? 9 : 12); return { a, b, k: r.int(2, level === 1 ? 5 : 9), up: level < 3 }; },
  build: ({ a, b, k, up }, _l, variant) => {
    const [x, y, X, Y] = up ? [a, b, a * k, b * k] : [a * k, b * k, a, b];
    const missingNum = variant === "numerator";
    const ans = q(missingNum ? X : Y);
    return {
      prompt: "Halla el número que falta para que las fracciones sean equivalentes.", interaction: "number",
      math: m.row(m.frac(x, y), m.op("="), missingNum ? m.frac(m.blank(), Y) : m.frac(X, m.blank())),
      answer: numSpec(ans, "integer"), hints: [up ? `${y} · ${k} = ${Y}. Haz lo mismo con el numerador.` : `${x} : ${k} = ${X}. Haz lo mismo con el denominador.`],
      workedSolution: pasos([[up ? `${x}/${y} = (${x} · ${k})/(${y} · ${k}) = ${X}/${Y}` : `${x}/${y} = (${x} : ${k})/(${y} : ${k}) = ${X}/${Y}`, "se multiplica o divide el numerador y el denominador por el mismo número"]], `${missingNum ? X : Y}`),
      errorSignatures: sigs(ans, [["CON_FRAC_ADD_DEN", q(missingNum ? x + (Y - y) : y + (X - x))]]),
      params: { a, b, k, up, check: { answer: missingNum ? `(${Y})*(${x})/(${y})` : `(${X})*(${y})/(${x})` } }, estimatedSeconds: 12,
    };
  },
});

defineFamily({
  id: "FRA.reduce", skillIds: ["FRA.reduce"], levels: [1, 2, 3], variants: ["standard", "twopart"],
  sample: (r, level) => { const [a, b] = frac(r, level === 1 ? 9 : 15); return { a, b, g: level === 1 ? r.int(2, 5) : level === 2 ? r.int(4, 18) : r.int(12, 40) }; },
  build: ({ a, b, g }, _l, variant) => {
    const A = a * g, B = b * g;
    const e = F(A, B);
    const ans = Q.of(a, b);
    const worked = pasos([[`m.c.d.(${A}, ${B}) = ${g}`, "el mayor número que divide a los dos"], [`${A} : ${g} = ${a}; ${B} : ${g} = ${b}`, "se dividen numerador y denominador entre el m.c.d."]], `${a}/${b}`);
    if (variant === "twopart") {
      const lcmWrong = Q.of(A * B, 1).div(Q.of(g));
      const parts: GeneratedPart[] = [
        { id: "gcd", label: `m.c.d.(${A}, ${B})`, interaction: "number", points: 1, spec: numSpec(Q.of(g), "integer") },
        { id: "result", label: `Simplifica ${A}/${B} hasta la fracción irreducible`, interaction: "fraction", points: 1, spec: numSpec(ans, "reducedFraction") },
      ];
      return {
        prompt: `Calcula el m.c.d. de ${A} y ${B} y simplifica la fracción ${A}/${B} hasta la fracción irreducible.`, math: m.frac(A, B), interaction: "steps", parts,
        hints: [`Busca el mayor número que divide a ${A} y a ${B}. Luego divide numerador y denominador entre él.`], workedSolution: worked,
        errorSignatures: sigs(Q.of(g), [["CON_GCD_LCM_SWAP", lcmWrong]], "gcd"),
        params: { a, b, g, check: { gcd: `(${A})/(${a})`, result: check(e) } }, estimatedSeconds: 35,
      };
    }
    return {
      prompt: "Simplifica hasta la fracción irreducible.", math: m.frac(A, B), interaction: "fraction", answer: numSpec(ans, "reducedFraction"), answerFormat: IRR,
      hints: [`Calcula el m.c.d. de ${A} y ${B} y divide los dos entre él.`], workedSolution: worked,
      errorSignatures: sigs(ans, [["CAL_ARITHMETIC", Q.of(A - 1, B - 1)]]), params: { a, b, g, check: { answer: check(e) } }, estimatedSeconds: 20,
    };
  },
});

defineFamily({
  id: "FRA.compare", skillIds: ["FRA.compare"], levels: [1, 2, 3], variants: ["ascending", "descending"],
  sample: (r, level) => {
    const n = level === 1 ? 3 : level === 2 ? 3 : 4;
    const fs: [number, number][] = [];
    const seen = new Set<string>();
    while (fs.length < n) {
      const f = level === 1 ? [r.int(1, 11), 12] as [number, number] : frac(r, 12, 3);
      const v = Q.of(f[0], f[1]);
      if (seen.has(v.toString())) continue;
      seen.add(v.toString());
      fs.push([Number(v.n), Number(v.d)]);
    }
    if (Number(lcmN(fs.map((f) => BigInt(f[1])))) > 180) throw new Reject("lcm");
    return { fs };
  },
  build: ({ fs }, _l, variant) => {
    const arr = fs as [number, number][];
    const desc = variant === "descending";
    const items = arr.map(([a, b], i) => ({ id: `i${i}`, text: `${a}/${b}`, math: JSON.stringify(m.frac(a, b)) }));
    const sorted = arr.map(([a, b], i) => ({ v: Q.of(a, b), d: b, a, id: `i${i}` })).sort((x, y) => (desc ? y.v.cmp(x.v) : x.v.cmp(y.v)));
    const byDen = [...sorted].sort((x, y) => (desc ? y.d - x.d : x.d - y.d) || x.a - y.a);
    const byNum = [...sorted].sort((x, y) => (desc ? y.a - x.a : x.a - y.a) || x.d - y.d);
    const L = Number(lcmN(arr.map((f) => BigInt(f[1]))));
    const key = (xs: { id: string }[]) => xs.map((s) => s.id).join();
    const sg: { tag: "CON_FRAC_ADD_DEN" | "CON_GCD_LCM_SWAP"; candidate: string[] }[] = [];
    if (key(byDen) !== key(sorted)) sg.push({ tag: "CON_FRAC_ADD_DEN", candidate: byDen.map((s) => s.id) });
    // common denominator taken as the m.c.d. instead of the m.c.m.: the numerators are compared as they are
    if (key(byNum) !== key(sorted) && key(byNum) !== key(byDen)) sg.push({ tag: "CON_GCD_LCM_SWAP", candidate: byNum.map((s) => s.id) });
    const sym = desc ? " > " : " < ";
    return {
      prompt: desc ? "Ordena de mayor a menor usando el signo >" : "Ordena de menor a mayor usando el signo <", interaction: "order", items,
      answer: { kind: "order", itemIds: sorted.map((s) => s.id) },
      hints: [`Busca el m.c.m. de los denominadores (${L}) y escríbelas todas con ese denominador común.`],
      workedSolution: pasos([
        [`m.c.m.(${arr.map((f) => f[1]).join(", ")}) = ${L}`, "el denominador común es el m.c.m., no el m.c.d."],
        `Denominador común ${L}: ${arr.map(([a, b]) => `${a}/${b} = ${(a * L) / b}/${L}`).join("; ")}`,
        `Orden: ${sorted.map((s) => `${s.a}/${s.d}`).join(sym)}`,
      ], sorted.map((s) => `${s.a}/${s.d}`).join(sym)),
      errorSignatures: sg,
      params: { fs, check: {} }, estimatedSeconds: 40,
    };
  },
});

defineFamily({
  id: "FRA.addsame", skillIds: ["FRA.addsame"], levels: [1, 2], variants: ["add", "sub"],
  sample: (r) => { const b = r.int(3, 12); const a1 = r.int(1, b - 1), a2 = r.int(1, b - 1); return { a1, a2, b }; },
  build: ({ a1, a2, b }, _l, variant) => {
    const [x, y] = variant === "sub" && a1 < a2 ? [a2, a1] : [a1, a2];
    if (variant === "sub" && x === y) throw new Reject("zero");
    const e = variant === "sub" ? sub(F(x, b), F(y, b)) : add(F(x, b), F(y, b));
    const wrong = variant === "sub" ? null : Q.of(x + y, 2 * b);
    const ans = evalE(e), tot = variant === "sub" ? x - y : x + y;
    return {
      ...fracAnswer(e, { x, y, b }, [["CON_FRAC_ADD_DEN", wrong]], "Mismo denominador: suma o resta los numeradores y deja el denominador.", 15),
      workedSolution: pasos([
        [`(${x} ${variant === "sub" ? "−" : "+"} ${y}) / ${b} = ${fr(tot, b)}`, "mismo denominador: se operan solo los numeradores"],
        ...(fq(ans) !== fr(tot, b) ? [[`${fr(tot, b)} = ${fq(ans)}`, "se simplifica"] as [string, string]] : []),
      ], fq(ans)),
    };
  },
});

function addSubFamily(id: string, o: BinOp) {
  defineFamily({
    id, skillIds: [id], levels: [1, 2, 3], variants: ["standard"],
    sample: (r, level) => {
      if (level === 1) { const b = r.int(2, 6), k = r.int(2, 4); const [a1] = frac(r, b); const [a2] = [r.int(1, b * k - 1)]; return { fs: [[a1, b], [a2, b * k]] }; }
      for (let i = 0; i < 50; i++) {
        const n = level === 3 ? 3 : 2;
        const fs = Array.from({ length: n }, () => frac(r, 12));
        if (new Set(fs.map((f) => f[1])).size < 2) continue;
        if (Number(lcmN(fs.map((f) => BigInt(f[1])))) > (level === 2 ? 60 : 180)) continue;
        return { fs };
      }
      throw new Reject("sample");
    },
    build: ({ fs }, level) => {
      const arr = fs as [number, number][];
      const ops: BinOp[] = arr.slice(1).map((_, i) => (level === 3 && i === 1 ? (o === "+" ? "-" : "+") : o));
      const e = chain(F(arr[0]![0], arr[0]![1]), ops.map((op, i) => [op, F(arr[i + 1]![0], arr[i + 1]![1])] as [BinOp, E]));
      const ans = evalE(e);
      // misconception: operate numerators and denominators separately
      const numW = arr.slice(1).reduce((s, [a], i) => (ops[i] === "+" ? s + a : s - a), arr[0]![0]);
      const denW = arr.reduce((s, [, b]) => s + b, 0);
      const L = Number(lcmN(arr.map((f) => BigInt(f[1]))));
      return {
        ...fracAnswer(e, { fs }, [["CON_FRAC_ADD_DEN", denW ? Q.of(numW, denW) : null]], `Primero el denominador común: el m.c.m. de los denominadores es ${L}.`, 45),
        workedSolution: (() => {
          const ns = arr.map(([a, b]) => (a * L) / b);
          const tot = ns.reduce((s2, n, i) => (i === 0 ? n : ops[i - 1] === "+" ? s2 + n : s2 - n), 0);
          const sym = (o: BinOp) => (o === "+" ? "+" : "−");
          const numsTxt = ns.map((n, i) => (i === 0 ? `${n}` : `${sym(ops[i - 1]!)} ${n}`)).join(" ");
          return pasos([
            [`m.c.m.(${arr.map((f) => f[1]).join(", ")}) = ${L}`, "denominador común"],
            `Denominador común ${L}: ${arr.map(([a, b]) => `${a}/${b} = ${(a * L) / b}/${L}`).join("; ")}`,
            [`(${numsTxt}) / ${L} = ${fr(tot, L)}`, "se operan solo los numeradores"],
            ...(fq(ans) !== fr(tot, L) ? [[`${fr(tot, L)} = ${fq(ans)}`, "se simplifica"] as [string, string]] : []),
          ], fq(ans));
        })(),
      };
    },
  });
}
addSubFamily("FRA.add", "+");
addSubFamily("FRA.sub", "-");

defineFamily({
  id: "FRA.mul", skillIds: ["FRA.mul"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ f1: frac(r, level === 1 ? 6 : 10), f2: frac(r, level === 1 ? 6 : 10), neg: level === 3 && r.chance(0.5) }),
  build: ({ f1, f2, neg }) => {
    const [a, b] = f1 as [number, number], [x, y] = f2 as [number, number];
    const e = mul(F(neg ? -a : a, b), F(x, y));
    const ans = evalE(e), nA = neg ? -a : a;
    return {
      ...fracAnswer(e, { f1, f2, neg }, [["CON_SIGN", () => evalE(e).neg()], ["READ_WRONG_OPERATION", () => Q.of(a, b).add(Q.of(x, y))]], "Multiplica los numeradores entre sí y los denominadores entre sí, y luego simplifica (también puedes simplificar antes).", 25),
      workedSolution: pasos([[`(${nA} · ${x}) / (${b} · ${y}) = ${fr(nA * x, b * y)}${fq(ans) !== fr(nA * x, b * y) ? ` = ${fq(ans)}` : ""}`, "numeradores entre sí y denominadores entre sí"]], fq(ans)),
    };
  },
});

defineFamily({
  id: "FRA.div", skillIds: ["FRA.div"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ f1: frac(r, level === 1 ? 6 : 15), f2: frac(r, level === 1 ? 6 : 15), neg: level === 3 && r.chance(0.5) }),
  build: ({ f1, f2, neg }) => {
    const [a, b] = f1 as [number, number], [x, y] = f2 as [number, number];
    const e = div(F(neg ? -a : a, b), F(x, y));
    const s = neg ? -1 : 1;
    return {
      ...fracAnswer(e, { f1, f2, neg }, [
        ["CON_FRAC_DIV_INVERSE", Q.of(s * a * x, b * y)],
        ["CON_FRAC_DIV_INVERSE", Q.of(s * b * x, a * y)],
        ["CON_FRAC_DIV_INVERSE", Q.of(s * b * y, a * x)],
      ], "Dividir entre una fracción es multiplicar por su inversa. Da la vuelta solo a la segunda fracción.", 30),
      workedSolution: (() => {
        const ans = evalE(e), nA = neg ? -a : a, prod = fr(nA * y, b * x);
        return [
          ...pasos([
            [`${fr(nA, b)} : ${x}/${y} = ${fr(nA, b)} · ${y}/${x}`, "dividir es multiplicar por la inversa"],
            `(${nA} · ${y}) / (${b} · ${x}) = ${prod}${fq(ans) !== prod ? ` = ${fq(ans)}` : ""}`,
          ], fq(ans)),
          `Comprobación: ${fq(ans)} · ${x}/${y} = ${fq(Q.of(nA, b))}`,
        ];
      })(),
    };
  },
});

defineFamily({
  id: "FRA.pow", skillIds: ["FRA.pow"], levels: [1, 2, 3], variants: ["standard"], minDistinct: 8,
  sample: (r, level) => ({ f: frac(r, level === 1 ? 5 : 7), e: r.int(2, level === 1 ? 2 : 3), neg: level >= 2 && r.chance(0.6) }),
  build: ({ f, e, neg }) => {
    const [a, b] = f as [number, number];
    const ex = pow(F(neg ? -a : a, b), e);
    const nA = neg ? -a : a, ans = evalE(ex);
    return { ...fracAnswer(ex, { f, e, neg }, [["CON_SIGN", () => evalE(ex).neg()], ["CON_POWER_MULT", Q.of((neg ? -a : a) * e, b * e)], ["CON_POWER_MULT", Q.of((neg ? -1 : 1) * a ** e, b)]],
      "Eleva al exponente el numerador y el denominador. Una base negativa con exponente par da un resultado positivo.", 20),
      workedSolution: pasos([
        [`(${fr(nA, b)})${sup(e)} = (${nA < 0 ? `−${a}` : a})${sup(e)} / ${b}${sup(e)}`, "se eleva el numerador y el denominador"],
        [`= ${fq(ans)}`, neg ? (e % 2 === 0 ? "base negativa con exponente par: positivo" : "base negativa con exponente impar: negativo") : "potencia de la fracción"],
      ], fq(ans)) };
  },
});

defineFamily({
  id: "FRA.mixed", skillIds: ["FRA.mixed"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ f: [frac(r, 6), frac(r, 6), frac(r, 6), frac(r, 4)], shape: level === 1 ? 0 : level === 2 ? 1 : 2 }),
  build: ({ f, shape }) => {
    const [[a, b], [x, y], [u, v], [p, s]] = f as [[number, number], [number, number], [number, number], [number, number]];
    const A = F(a!, b!), B = F(x!, y!), C = F(u!, v!), D = F(p!, s!);
    let e: E, wrong: Q;
    const powWrong: Q[] = [];
    if (shape === 0) { e = add(A, mul(B, C)); wrong = evalE(mul(par(add(A, B)), C)); }
    else if (shape === 1) {
      e = sub(add(A, mul(B, C)), pow(D, 2)); wrong = evalE(sub(mul(par(add(A, B)), C), pow(D, 2)));
      // (p/s)² done wrong: squaring only the numerator, only the denominator, or multiplying by the exponent
      for (const w of [Q.of(p! * p!, s!), Q.of(p!, s! * s!), Q.of(2 * p!, s! * s!), Q.of(2 * p!, s!)]) powWrong.push(evalE(sub(add(A, mul(B, C)), N(w, "frac"))));
    }
    else { e = mul(par(sub(A, B)), div(C, D)); wrong = evalE(sub(A, mul(B, div(C, D)))); } // wrong: ignoring the brackets
    if (Number(lcmN([b!, y!, v!, s!].map(BigInt))) > 180) throw new Reject("lcm");
    return fracAnswer(e, { f, shape }, [["CON_PRECEDENCE", wrong], ...powWrong.map((w) => ["CON_POWER_MULT", w] as [Parameters<typeof sigs>[1][number][0], Q]), ], "Orden: paréntesis, potencias, multiplicaciones y divisiones (de izquierda a derecha), y después sumas y restas.", 90);
  },
});

defineFamily({
  id: "FRA.quantity", skillIds: ["FRA.quantity"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => { const [a, b] = frac(r, level === 1 ? 6 : 12); return { a, b, k: r.int(2, level === 3 ? 30 : 12) }; },
  build: ({ a, b, k }) => {
    const n = b * k;
    const ans = q(a * k);
    return {
      prompt: `Calcula ${a}/${b} de ${n}.`, math: m.row(m.frac(a, b), m.text(" de "), n), interaction: "number", answer: numSpec(ans, "integer"),
      hints: [`Primero calcula 1/${b} de ${n} y luego multiplica por ${a}.`], workedSolution: pasos([[`${n} : ${b} = ${k}`, `se calcula 1/${b} de ${n}`], [`${k} · ${a} = ${a * k}`, `se multiplica por ${a}`]], `${a * k}`),
      errorSignatures: sigs(ans, [["READ_WRONG_OPERATION", Q.of(n * b, a)], ["READ_WRONG_OPERATION", q(n * a * b)]]),
      params: { a, b, k, check: { answer: `(${a}/${b})*(${n})` } }, estimatedSeconds: 15,
    };
  },
});

void N; void c; void lcm;
