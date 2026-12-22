import { defineFamily, Reject, type GeneratedPart } from "../registry";
import type { Rng } from "../prng";
import { lcm, gcd } from "@/math/numtheory";
import { Q, q, numSpec, sigs, c, t, choices, seeded, yesNo, randDec, pasos } from "./helpers";
import type { ErrorTag, ErrorSignature } from "../types";

/** A worked chain where one line contains a planted misconception. */
type Chain = { lines: string[]; wrongLine: number; correct: Q; correctText: string; reason: string; otherReasons: string[]; tag: ErrorTag; skill: string; check: string; require: "integer" | "decimal" | "reducedFraction" | "any" };

const supT = (e: number) => String(e).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join("");
const REASONS = {
  powQuot: "Al dividir potencias de la misma base, se restan los exponentes",
  powProd: "Al multiplicar potencias de la misma base, se suman los exponentes",
  fracDen: "Para sumar o restar fracciones hace falta un denominador común; los denominadores no se restan",
  decPlace: "Compara posición a posición: primero las décimas y después las centésimas",
  sign: "Restar un número negativo es lo mismo que sumar su opuesto",
  prec: "La multiplicación se hace antes que la suma",
  decAlign: "Alinea las comas antes de sumar",
} as const;
const allReasons = Object.values(REASONS);

function chainFor(kind: string, r: Rng): Chain {
  switch (kind) {
    case "power": {
      const a = r.int(2, 3), x = r.int(5, 8), y = r.int(2, 3);
      const wrongE = x + y, rightE = x - y;
      return { lines: [`${a}${supT(x)} : ${a}${supT(y)}`, `= ${a}${supT(wrongE)}`, `= ${a ** wrongE}`], wrongLine: 1, correct: q(a ** rightE), correctText: `${a}${supT(rightE)} = ${a ** rightE}`, reason: REASONS.powQuot, otherReasons: [REASONS.powProd, REASONS.prec, REASONS.sign], tag: "CON_POWER_QUOTIENT", skill: "POW.samebase", check: `${a ** x}/${a ** y}`, require: "integer" };
    }
    case "fraction": {
      const b = r.int(2, 6) * 2, d = b / 2, a = r.int(b / 2 + 1, b - 1), cc = r.int(1, d - 1);
      if (a <= cc) throw new Reject("order");
      const right = Q.of(a, b).sub(Q.of(cc, d));
      if (right.sign() <= 0 || b === d) throw new Reject("neg");
      return { lines: [`${a}/${b} − ${cc}/${d}`, `= ${a - cc}/${b - d}`], wrongLine: 1, correct: right, correctText: `${a}/${b} − ${(cc * b) / d}/${b} = ${t(right)}`, reason: REASONS.fracDen, otherReasons: [REASONS.powQuot, REASONS.decPlace, REASONS.prec], tag: "CON_FRAC_ADD_DEN", skill: "FRA.sub", check: `${a}/${b}-${cc}/${d}`, require: "reducedFraction" };
    }
    case "sign": {
      const a = r.int(3, 12), b = r.int(1, 9), cc = r.int(1, 9);
      const right = -a + b + cc;
      return { lines: [`−${a} + ${b} − (−${cc})`, `= −${a} + ${b} − ${cc}`, `= ${t(-a + b - cc)}`], wrongLine: 1, correct: q(right), correctText: `−${a} + ${b} + ${cc} = ${t(right)}`, reason: REASONS.sign, otherReasons: [REASONS.prec, REASONS.powProd, REASONS.fracDen], tag: "CON_SIGN", skill: "INT.dblneg", check: `-${a}+${b}+${cc}`, require: "integer" };
    }
    case "precedence": {
      const a = r.int(2, 9), b = r.int(2, 9), cc = r.int(2, 9);
      return { lines: [`${a} + ${b} · ${cc}`, `= ${a + b} · ${cc}`, `= ${(a + b) * cc}`], wrongLine: 1, correct: q(a + b * cc), correctText: `${a} + ${b * cc} = ${a + b * cc}`, reason: REASONS.prec, otherReasons: [REASONS.sign, REASONS.powQuot, REASONS.decAlign], tag: "CON_PRECEDENCE", skill: "ORD.paren", check: `${a}+${b}*${cc}`, require: "integer" };
    }
    default: {
      const x = randDec(r, 2, 1, 9), y = randDec(r, 1, 1, 9);
      const xs = t(x), ys = t(y);
      const wrong = Q.of(Number(xs.replace(",", "")) + Number(ys.replace(",", "")), 100);
      const right = x.add(y);
      if (wrong.eq(right)) throw new Reject("same");
      return { lines: [`${xs} + ${ys}`, `= ${t(wrong)}`], wrongLine: 1, correct: right, correctText: `${xs} + ${t(y)}0 = ${t(right)}`, reason: REASONS.decAlign, otherReasons: [REASONS.decPlace, REASONS.prec, REASONS.sign], tag: "CON_DEC_ALIGN", skill: "DEC.add", check: `${c(x)}+${c(y)}`, require: "decimal" };
    }
  }
}

defineFamily({
  id: "COM.error", skillIds: ["COM.error"], levels: [1, 2, 3], variants: ["power", "fraction", "sign", "precedence", "decimal", "compare", "marc"],
  sample: (r, _l, variant) => ({ seed: r.int(0, 1e9), variant }),
  build: (p, level, variant) => {
    if (variant === "compare") return compareChain(p, level);
    if (variant === "marc") return marcChain(p, level);
    const ch = chainFor(variant, seeded(p));
    const lineChoices = ch.lines.map((l, i) => ({ id: `l${i}`, text: `Línea ${i + 1}: ${l}` }));
    const rs = choices(seeded({ ...p, r: 1 }), { text: ch.reason }, ch.otherReasons.map((x) => ({ text: x })));
    const parts: GeneratedPart[] = [
      { id: "line", label: "¿Qué línea tiene el primer error?", interaction: "choice", points: 1, choices: lineChoices, spec: { kind: "choice", choiceIds: [`l${ch.wrongLine}`], exactSet: false } },
      { id: "value", label: "Resultado final correcto", interaction: ch.require === "reducedFraction" ? "fraction" : "number", points: 1, spec: numSpec(ch.correct, ch.require) },
      ...(level >= 2 ? [{ id: "reason", label: "¿Qué regla se ha incumplido?", interaction: "choice" as const, points: 1, choices: rs.choices, spec: rs.spec }] : []),
    ];
    return {
      prompt: "Una compañera ha resuelto esto. Encuentra la primera línea incorrecta, corrige el resultado y explica el error.", interaction: "steps", parts, skillIds: ["COM.error", ch.skill],
      hints: ["Compara cada línea con la anterior."], workedSolution: pasos([[`El error está en la línea ${ch.wrongLine + 1}`, ch.reason], `Correcto: ${ch.correctText}`], fqt(ch.correct)),
      errorSignatures: [], params: { ...p, check: { value: ch.check } }, estimatedSeconds: 90,
    };
  },
});

defineFamily({
  id: "COM.validate", skillIds: ["COM.validate"], levels: [1, 2, 3], variants: ["division", "subtraction"],
  sample: (r) => ({ d: r.int(11, 25), qt: r.int(12, 60), ok: r.chance(0.5), off: r.pick([-2, -1, 1, 2]) }),
  build: (p, _l, variant) => {
    const { d, qt, ok, off } = p as { d: number; qt: number; ok: boolean; off: number };
    const n = d * qt;
    const claimed = ok ? qt : qt + off;
    const isDiv = variant === "division";
    const claim = isDiv ? `${n} : ${d} = ${claimed}` : `${n} − ${d} = ${ok ? n - d : n - d + off}`;
    const right = isDiv ? `${claimed} · ${d}` : `${ok ? n - d : n - d + off} + ${d}`;
    const ch = choices(seeded(p), { text: right }, isDiv ? [{ text: `${n} · ${d}` }, { text: `${claimed} + ${d}` }, { text: `${n} − ${claimed}` }] : [{ text: `${n} + ${d}` }, { text: `${n} − ${ok ? n - d : n - d + off}` }, { text: `${d} − ${n}` }]);
    const yn = yesNo(ok);
    return {
      prompt: `Una compañera ha escrito: ${claim}. Compruébalo con la operación inversa.`, interaction: "steps",
      parts: [{ id: "how", label: "¿Qué cálculo lo comprueba?", interaction: "choice", points: 1, choices: ch.choices, spec: ch.spec }, { id: "ok", label: "¿Es correcto el resultado?", interaction: "choice", points: 1, choices: yn.choices, spec: yn.spec }],
      hints: [isDiv ? "La división se comprueba con la multiplicación." : "La resta se comprueba con la suma."],
      workedSolution: pasos([[isDiv ? `${claimed} · ${d} = ${claimed * d} ${claimed * d === n ? "=" : "≠"} ${n}` : `${right} = ${(ok ? n - d : n - d + off) + d} ${ok ? "=" : "≠"} ${n}`, isDiv ? "la división se comprueba con la multiplicación" : "la resta se comprueba con la suma"]], ok ? "correcto" : "incorrecto"),
      errorSignatures: [], params: { ...p, check: {} }, estimatedSeconds: 45,
    };
  },
});

defineFamily({
  id: "COM.equality", skillIds: ["COM.equality", "COM.steps"], levels: [1, 2, 3], variants: ["standard"],
  // validity is a private param: the public template id must not reveal the answer
  sample: (r) => ({ a: r.int(2, 9), b: r.int(2, 9), k: r.int(2, 5), valid: r.chance(0.5) }),
  build: (p) => {
    const { a, b, k } = p as { a: number; b: number; k: number };
    const valid = p.valid as boolean;
    const text = valid ? `${a} + ${b} · ${k} = ${a} + ${b * k} = ${a + b * k}` : `${a} + ${b} = ${a + b} · ${k} = ${(a + b) * k}`;
    const yn = yesNo(valid);
    const rs = choices(seeded(p), { text: valid ? "Cada expresión es igual a la siguiente" : `${a} + ${b} no es igual a ${a + b} · ${k}` }, valid
      ? [{ text: `${a} + ${b} no es igual a ${a + b} · ${k}` }, { text: "No se pueden escribir dos signos =" }, { text: "La multiplicación se ha hecho demasiado pronto" }]
      : [{ text: "Cada expresión es igual a la siguiente" }, { text: "No se pueden escribir dos signos =" }, { text: "La multiplicación se ha hecho demasiado pronto" }]);
    return {
      prompt: `¿Es correcta esta cadena de igualdades? ${text}`, interaction: "steps",
      parts: [{ id: "valid", label: "¿Es verdadero cada signo =?", interaction: "choice", points: 1, choices: yn.choices, spec: yn.spec }, { id: "why", label: "¿Por qué?", interaction: "choice", points: 1, choices: rs.choices, spec: rs.spec }],
      hints: ["Lee cada = por separado: ¿el lado izquierdo es realmente igual al derecho?"], workedSolution: pasos([valid ? `${a} + ${b} · ${k} = ${a} + ${b * k} = ${a + b * k}` : `${a} + ${b} = ${a + b}, pero ${a + b} · ${k} = ${(a + b) * k} → el segundo = es falso; escribe líneas separadas`], valid ? "cadena válida" : "cadena no válida"),
      errorSignatures: [], params: { ...p, check: {} }, estimatedSeconds: 45,
    };
  },
});

const RULES = [
  { step: (a: number, x: number, y: number) => `${a}${supT(x)} · ${a}${supT(y)} = ${a}${supT(x + y)}`, rule: REASONS.powProd },
  { step: (a: number, x: number, y: number) => `${a}${supT(x + y)} : ${a}${supT(y)} = ${a}${supT(x)}`, rule: REASONS.powQuot },
  { step: (a: number, x: number, y: number) => `(${a}${supT(x)})${supT(y)} = ${a}${supT(x * y)}`, rule: "Potencia de una potencia: se multiplican los exponentes" },
  { step: (a: number, x: number, y: number) => `${x}/${a + x} : ${y}/${a} = ${x}/${a + x} · ${a}/${y}`, rule: "Dividir entre una fracción es multiplicar por su inversa" },
  { step: (a: number, x: number) => `${a} − (−${x}) = ${a} + ${x}`, rule: REASONS.sign },
];

defineFamily({
  id: "COM.rule", skillIds: ["COM.rule"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r) => ({ i: r.int(0, RULES.length - 1), a: r.int(2, 7), x: r.int(2, 6), y: r.int(2, 4) }),
  build: (p) => {
    const { i, a, x, y } = p as { i: number; a: number; x: number; y: number };
    const R = RULES[i]!;
    const others = [...RULES.filter((_, j) => j !== i).map((o) => o.rule), REASONS.prec].slice(0, 3);
    const ch = choices(seeded(p), { text: R.rule }, others.map((o) => ({ text: o })));
    return {
      prompt: `¿Qué regla justifica este paso? ${R.step(a, x, y)}`, interaction: "choice", choices: ch.choices, answer: ch.spec,
      hints: ["¿Qué ha cambiado entre el lado izquierdo y el derecho?"], workedSolution: pasos([R.step(a, x, y)], R.rule), errorSignatures: [], params: { ...p, check: {} }, estimatedSeconds: 30,
    };
  },
});

const PROBLEMS = [
  (r: Rng) => { const s = r.int(15, 30), b = s * r.int(2, 5), e = r.int(3, 8); return { res: `${b / s + e} €`, text: `${s} alumnos, autobús ${b} €, entrada ${e} € cada uno. ¿Coste por alumno?`, steps: [`Busco: coste por alumno`, `Datos: ${s} alumnos, ${b} €, ${e} €`, `Operación: ${b} : ${s} y después + ${e}`, `Cálculo: ${b / s} + ${e} = ${b / s + e}`, `Unidad: €`, `Comprobación: ${s} · ${b / s + e} = ${b} + ${s} · ${e}`] }; },
  (r: Rng) => { const L = r.int(3, 9), p = r.pick([25, 50]); return { res: `${(L * 100) / p} trozos`, text: `Una cuerda de ${L} m se corta en trozos de ${p} cm. ¿Cuántos trozos salen?`, steps: [`Busco: número de trozos`, `Datos: ${L} m = ${L * 100} cm, ${p} cm`, `Operación: ${L * 100} : ${p}`, `Cálculo: ${(L * 100) / p}`, `Unidad: trozos`, `Comprobación: ${(L * 100) / p} · ${p} = ${L * 100} cm`] }; },
];

defineFamily({
  id: "COM.steps", skillIds: ["COM.steps"], levels: [2, 3], variants: ["bus", "rope"],
  sample: (r, _l, variant) => ({ seed: r.int(0, 1e9), variant }),
  build: (p, _l, variant) => {
    const pr = PROBLEMS[variant === "bus" ? 0 : 1]!(seeded(p));
    // shuffle first, then name by displayed position, so ids carry no information about the order
    const shuffled = seeded({ ...p, o: 1 }).shuffle(pr.steps.map((text, correctIndex) => ({ text, correctIndex })));
    const items = shuffled.map((s, i) => ({ id: `s${i}`, text: s.text }));
    const answerIds = pr.steps.map((_, k) => `s${shuffled.findIndex((s) => s.correctIndex === k)}`);
    return {
      prompt: `Ordena los pasos de la solución. Problema: ${pr.text}`, interaction: "order", items, answer: { kind: "order", itemIds: answerIds },
      hints: ["Qué busco → qué datos necesito → qué operación y por qué → cálculo → unidad → comprobación."], workedSolution: pasos(pr.steps, pr.res),
      errorSignatures: [], params: { ...p, check: {} }, estimatedSeconds: 60,
    };
  },
});

void lcm;

/** "0,9 < 0,099" style error: the learner picks the wrong line, the bigger number and the rule. */
function compareChain(p: Record<string, unknown>, level: number) {
  const r = seeded(p);
  const d = r.int(1, 9), e = r.int(1, 9);
  const big = Q.of(d, 10), small = Q.of(d * 10 + e, 1000);
  const lines = [`Compara ${t(big)} y ${t(small)}`, `${t(small)} tiene más cifras, así que ${t(big)} < ${t(small)}`];
  const which = choices(seeded({ ...p, w: 1 }), { text: t(big) }, [{ text: t(small), tag: "CON_DEC_COMPARE" as const }, { text: "Son iguales" }]);
  const rs = choices(seeded({ ...p, r: 1 }), { text: REASONS.decPlace }, [{ text: REASONS.decAlign }, { text: REASONS.prec }, { text: REASONS.sign }]);
  const parts: GeneratedPart[] = [
    { id: "line", label: "¿Qué línea tiene el primer error?", interaction: "choice", points: 1, choices: lines.map((l, i) => ({ id: `l${i}`, text: `Línea ${i + 1}: ${l}` })), spec: { kind: "choice", choiceIds: ["l1"], exactSet: false } },
    { id: "bigger", label: "¿Qué número es mayor?", interaction: "choice", points: 1, choices: which.choices, spec: which.spec },
    ...(level >= 2 ? [{ id: "reason", label: "¿Qué regla se ha incumplido?", interaction: "choice" as const, points: 1, choices: rs.choices, spec: rs.spec }] : []),
  ];
  return {
    prompt: "Una compañera ha resuelto esto. Encuentra la primera línea incorrecta, corrige el resultado y explica el error.", interaction: "steps" as const, parts, skillIds: ["COM.error", "DEC.order"],
    hints: ["Escribe los dos con el mismo número de cifras decimales."], workedSolution: pasos([[`${t(big)} = ${t(big)}00`, "mismo número de cifras decimales"], [`${t(big)}00 > ${t(small)}`, REASONS.decPlace]], `${t(big)} > ${t(small)}`),
    errorSignatures: which.sigs.map((s) => ({ ...s, partId: "bigger" })), params: { ...p, check: {} }, estimatedSeconds: 60,
  };
}

/** Fraction text for the corrected value: "3/4" (never a decimal). */
function fqt(v: Q): string {
  return `${v.n < 0n ? "−" : ""}${v.n < 0n ? -v.n : v.n}${v.d === 1n ? "" : "/" + v.d}`;
}

type MarcLine = { text: string; correct: Q; fix: string; reason: string; wrong: Q; tag: ErrorTag; check: string; require: "integer" | "reducedFraction" };
const MARC_REASONS = {
  powmul: "El exponente indica cuántas veces se multiplica la base por sí misma; no se multiplica por la base",
  powpow: "Potencia de una potencia: se multiplican los exponentes, no se suman",
  fracdiv: "Dividir entre una fracción es multiplicar por su inversa; hay que darle la vuelta a la segunda fracción",
  fracadd: "Para sumar fracciones hace falta un denominador común; no se suman numeradores con numeradores y denominadores con denominadores",
  sign: "Si los dos números son negativos, se suman sus valores y el resultado se queda con signo menos",
  prec: "La multiplicación se hace antes que la suma",
} as const;
type MarcKind = keyof typeof MARC_REASONS;
const MARC_KINDS = Object.keys(MARC_REASONS) as MarcKind[];

function marcLine(kind: MarcKind, r: Rng): MarcLine {
  switch (kind) {
    case "powmul": {
      const a = r.int(3, 6), e = r.int(2, 3);
      return { text: `${a}${supT(e)} = ${a * e}`, correct: q(a ** e), fix: `${a}${supT(e)} = ${Array(e).fill(a).join(" · ")} = ${a ** e}`, reason: MARC_REASONS.powmul, wrong: q(a * e), tag: "CON_POWER_MULT", check: Array(e).fill(`(${a})`).join("*"), require: "integer" };
    }
    case "powpow": {
      const a = r.int(2, 3), x = r.int(2, 3), y = r.int(2, a === 3 ? 2 : 3);
      return { text: `(${a}${supT(x)})${supT(y)} = ${a}${supT(x + y)}`, correct: q(a ** (x * y)), fix: `(${a}${supT(x)})${supT(y)} = ${a}${supT(x * y)} = ${a ** (x * y)}`, reason: MARC_REASONS.powpow, wrong: q(a ** (x + y)), tag: "CON_POWER_NESTED", check: Array(x * y).fill(`(${a})`).join("*"), require: "integer" };
    }
    case "fracdiv": {
      for (let i = 0; i < 50; i++) {
        const b = r.int(2, 9), a = r.int(1, b - 1), d = r.int(2, 9), cc = r.int(1, d - 1);
        if (gcd(BigInt(a), BigInt(b)) !== 1n || gcd(BigInt(cc), BigInt(d)) !== 1n) continue;
        const right = Q.of(a * d, b * cc), wrong = Q.of(a * cc, b * d);
        if (right.eq(wrong)) continue;
        return { text: `${a}/${b} : ${cc}/${d} = ${a * cc}/${b * d}`, correct: right, fix: `${a}/${b} : ${cc}/${d} = ${a}/${b} · ${d}/${cc} = ${a * d}/${b * cc}${fqt(right) !== `${a * d}/${b * cc}` ? ` = ${fqt(right)}` : ""}`, reason: MARC_REASONS.fracdiv, wrong, tag: "CON_FRAC_DIV_INVERSE", check: `(${a}/${b})/(${cc}/${d})`, require: "reducedFraction" };
      }
      throw new Reject("fracdiv");
    }
    case "fracadd": {
      for (let i = 0; i < 50; i++) {
        const b = r.int(2, 6), d = r.int(2, 6), a = r.int(1, b - 1), cc = r.int(1, d - 1);
        if (b === d) continue;
        const right = Q.of(a, b).add(Q.of(cc, d)), wrong = Q.of(a + cc, b + d);
        if (right.eq(wrong)) continue;
        const L = Number(lcm(BigInt(b), BigInt(d)));
        return { text: `${a}/${b} + ${cc}/${d} = ${a + cc}/${b + d}`, correct: right, fix: `${a}/${b} + ${cc}/${d} = ${(a * L) / b}/${L} + ${(cc * L) / d}/${L} = ${fqt(right)}`, reason: MARC_REASONS.fracadd, wrong, tag: "CON_FRAC_ADD_DEN", check: `(${a}/${b})+(${cc}/${d})`, require: "reducedFraction" };
      }
      throw new Reject("fracadd");
    }
    case "sign": {
      const a = r.int(3, 9), b = r.int(2, 9);
      if (a === b) throw new Reject("same");
      return { text: `−${a} − ${b} = ${t(-(a - b))}`, correct: q(-(a + b)), fix: `−${a} − ${b} = −${a + b}`, reason: MARC_REASONS.sign, wrong: q(-(a - b)), tag: "CON_SIGN", check: `-${a}-${b}`, require: "integer" };
    }
    case "prec": {
      const a = r.int(2, 9), b = r.int(2, 9), cc = r.int(2, 9);
      return { text: `${a} + ${b} · ${cc} = ${(a + b) * cc}`, correct: q(a + b * cc), fix: `${a} + ${b} · ${cc} = ${a} + ${b * cc} = ${a + b * cc}`, reason: MARC_REASONS.prec, wrong: q((a + b) * cc), tag: "CON_PRECEDENCE", check: `${a}+${b}*${cc}`, require: "integer" };
    }
  }
}

/** "Marc ha cometido un error en cada línea": three lines, each with its own planted error. */
function marcChain(p: Record<string, unknown>, level: number) {
  const r = seeded(p);
  const pool = level === 1 ? MARC_KINDS.filter((k) => k !== "powpow" && k !== "fracdiv") : MARC_KINDS;
  const kinds = r.shuffle([...pool]).slice(0, 3);
  const lines = kinds.map((k) => marcLine(k, r));
  const parts: GeneratedPart[] = [];
  const sg: ErrorSignature[] = [];
  const checks: Record<string, string> = {};
  lines.forEach((ln, i) => {
    const n = i + 1;
    const rs = choices(seeded({ ...p, r: n }), { text: ln.reason }, r.shuffle(MARC_KINDS.filter((k) => k !== kinds[i])).slice(0, 3).map((k) => ({ text: MARC_REASONS[k] })));
    parts.push(
      { id: `v${n}`, label: `Línea ${n}: ${ln.text}. Escribe el resultado correcto`, interaction: ln.require === "reducedFraction" ? "fraction" : "number", points: 1, spec: numSpec(ln.correct, ln.require) },
      { id: `r${n}`, label: `Línea ${n}: ¿qué error ha cometido Marc?`, interaction: "choice", points: 1, choices: rs.choices, spec: rs.spec },
    );
    checks[`v${n}`] = ln.check;
    sg.push(...sigs(ln.correct, [[ln.tag, ln.wrong]], `v${n}`));
  });
  return {
    prompt: "Marc ha cometido un error en cada línea. Escribe la operación corregida y explica el error.", interaction: "steps" as const, parts, skillIds: ["COM.error"],
    hints: ["Rehaz cada línea con la regla correcta y compara con lo que escribió Marc."],
    workedSolution: pasos(lines.map((ln, i) => [`Línea ${i + 1}: ${ln.fix}`, ln.reason] as [string, string]), lines.map((ln) => fqt(ln.correct)).join("; ")),
    errorSignatures: sg, params: { ...p, check: checks }, estimatedSeconds: 150,
  };
}
