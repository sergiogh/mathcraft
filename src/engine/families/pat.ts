import { defineFamily, Reject, type GeneratedPart } from "../registry";
import { Q, q, numSpec, sigs, c, t, choices, seeded, yesNo, dq, plural, pasos } from "./helpers";
import type { Rng } from "../prng";

type Rule = { kind: "linear"; a: number; b: number } | { kind: "square"; c: number } | { kind: "rect" };
const val = (r: Rule, n: number) => (r.kind === "linear" ? r.a * n + r.b : r.kind === "square" ? n * n + r.c : n * (n + 1));
const ruleText = (r: Rule) => (r.kind === "linear" ? `${r.a}n ${r.b < 0 ? "−" : "+"} ${Math.abs(r.b)}` : r.kind === "square" ? (r.c ? `n² + ${r.c}` : "n²") : "n(n + 1)");
const ruleCheck = (r: Rule, n: number) => (r.kind === "linear" ? `${r.a}*${n}+(${r.b})` : r.kind === "square" ? `${n}*${n}+${r.c}` : `${n}*(${n}+1)`);
const coeffs = (r: Rule): Q[] => (r.kind === "linear" ? [q(r.b), q(r.a), q(0)] : r.kind === "square" ? [q(r.c), q(0), q(1)] : [q(0), q(1), q(1)]);

function sampleRule(r: Rng, level: number): Rule {
  if (level === 1) return { kind: "linear", a: r.int(2, 6), b: r.int(1, 9) };
  if (level === 2) return r.chance(0.6) ? { kind: "linear", a: r.int(2, 9), b: r.int(-3, 12) || 1 } : { kind: "square", c: r.int(0, 5) };
  return r.pick<Rule>([{ kind: "rect" }, { kind: "square", c: r.int(0, 9) }, { kind: "linear", a: r.int(3, 12), b: r.int(-5, 15) || 2 }]);
}
/** Rule evaluated in words, school style: 3 · 4 + 2 = 14. */
const evalText = (r: Rule, n: number) =>
  r.kind === "linear" ? `${r.a} · ${n} ${r.b < 0 ? "−" : "+"} ${Math.abs(r.b)} = ${val(r, n)}` : r.kind === "square" ? `${n} · ${n}${r.c ? ` + ${r.c}` : ""} = ${val(r, n)}` : `${n} · ${n + 1} = ${val(r, n)}`;
const tableVisual = (r: Rule, upto: number, hide: number[]) => ({
  kind: "table" as const, header: ["Figura n", ...Array.from({ length: upto }, (_, i) => String(i + 1))],
  rows: [["Piezas", ...Array.from({ length: upto }, (_, i) => (hide.includes(i + 1) ? "?" : String(val(r, i + 1))))]],
});

defineFamily({
  id: "PAT.table", skillIds: ["PAT.table"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ rule: sampleRule(r, level) }),
  build: ({ rule }) => {
    const R = rule as Rule;
    if (val(R, 1) <= 0) throw new Reject("neg");
    return {
      prompt: "Se construye una secuencia de figuras con piezas. Completa la tabla para las figuras 4 y 5.", visual: tableVisual(R, 5, [4, 5]), interaction: "steps",
      parts: [4, 5].map((n) => ({ id: `f${n}`, label: `Figura ${n}`, interaction: "number" as const, points: 1, spec: numSpec(q(val(R, n)), "integer") })),
      hints: [R.kind === "linear" ? `Mira cuánto crece de una figura a la siguiente.` : "Mira las diferencias entre figuras: ¿también van creciendo?"],
      workedSolution: pasos([[`Regla: ${ruleText(R)}`, "mira cómo crecen las piezas de una figura a la siguiente"], `Figura 4: ${evalText(R, 4)}`, `Figura 5: ${evalText(R, 5)}`], `figura 4 = ${val(R, 4)}, figura 5 = ${val(R, 5)}`),
      errorSignatures: [], params: { rule, check: { f4: ruleCheck(R, 4), f5: ruleCheck(R, 5) } }, estimatedSeconds: 40,
    };
  },
});

defineFamily({
  id: "PAT.linear", skillIds: ["PAT.linear"], levels: [1, 2, 3], variants: ["value", "inverse"],
  sample: (r, level) => ({ a: r.int(2, level === 1 ? 5 : 9), b: r.int(1, 10), n: r.int(6, level === 3 ? 60 : 25) }),
  build: ({ a, b, n }, _l, variant) => {
    const v = a * n + b;
    if (variant === "inverse") {
      const ans = q(n);
      return {
        prompt: `La figura n tiene ${a}n + ${b} sillas. ¿Qué figura tiene exactamente ${v} sillas?`, interaction: "number", answer: numSpec(ans, "integer"),
        hints: [`Deshaz la regla: resta ${b} y después divide entre ${a}.`],
        workedSolution: [...pasos([[`${v} − ${b} = ${v - b}`, "quita la parte fija"], [`${v - b} : ${a} = ${n}`, `divide entre lo que crece en cada figura`]], `figura ${n}`), `Comprobación: ${a} · ${n} + ${b} = ${v}`],
        errorSignatures: sigs(ans, [["READ_WRONG_OPERATION", Q.of(v + b, a)], ["READ_WRONG_OPERATION", Q.of(v, a).sub(q(b))]]), params: { a, b, n, check: { answer: `(${v}-${b})/${a}` } }, estimatedSeconds: 30,
      };
    }
    const ans = q(v);
    return {
      prompt: `La figura n tiene ${a}n + ${b} sillas. ¿Cuántas sillas tiene la figura ${n}?`, interaction: "number", answer: numSpec(ans, "integer"),
      hints: [`Sustituye n por ${n}.`], workedSolution: pasos([[`${a} · ${n} = ${a * n}`, `sustituye n por ${n}`], [`${a * n} + ${b} = ${v}`, "suma la parte fija"]], `${v} sillas`), errorSignatures: sigs(ans, [["CON_PRECEDENCE", q(a * (n + b))]]),
      params: { a, b, n, check: { answer: `${a}*${n}+${b}` } }, estimatedSeconds: 15,
    };
  },
});

defineFamily({
  id: "PAT.quadratic", skillIds: ["PAT.quadratic"], levels: [1, 2, 3], variants: ["square", "rect"], minDistinct: 10,
  sample: (r, level) => ({ n: r.int(3, level === 1 ? 12 : level === 2 ? 20 : 40) }),
  build: ({ n }, _l, variant) => {
    const v = variant === "square" ? n * n : n * (n + 1);
    const ans = q(n);
    return {
      prompt: variant === "square" ? `La figura n es un cuadrado de n · n baldosas. ¿Qué figura usa exactamente ${v} baldosas?` : `La figura n es un rectángulo con n filas y n + 1 columnas. ¿Qué figura tiene exactamente ${v} piezas?`,
      interaction: "number", answer: numSpec(ans, "integer"),
      hints: [variant === "square" ? `¿Qué número multiplicado por sí mismo da ${v}?` : `Busca dos números consecutivos cuyo producto sea ${v}.`],
      workedSolution: [...pasos(variant === "square" ? [[`√${v} = ${n}`, "la raíz cuadrada deshace el cuadrado"]] : [[`${n} · ${n + 1} = ${v}`, "busca dos números consecutivos cuyo producto sea " + v]], `figura ${n}`), `Comprobación: ${variant === "square" ? `${n} · ${n}` : `${n} · ${n + 1}`} = ${v}`],
      errorSignatures: sigs(ans, [["CON_POWER_MULT", Number.isInteger(v / 2) ? q(v / 2) : null], ["CAL_ARITHMETIC", q(n + 1)]]),
      params: { n, check: { answer: `(${n})` } }, estimatedSeconds: 25,
    };
  },
});

defineFamily({
  id: "PAT.rule", skillIds: ["PAT.rule"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ rule: sampleRule(r, level) }),
  build: ({ rule }) => {
    const R = rule as Rule;
    if (val(R, 1) <= 0) throw new Reject("neg");
    return {
      prompt: "Escribe la regla del número de piezas de la figura n. Usa n, por ejemplo 3n + 1 o n(n + 1).", visual: tableVisual(R, 4, []), interaction: "expression",
      answer: { kind: "expression", grammar: R.kind === "linear" ? "linearN" : "quadraticN", canonicalCoefficients: coeffs(R).map((x) => x.toJSON()) },
      hints: [R.kind === "linear" ? `Crece ${R.a} cada vez, así que la regla empieza por ${R.a}n.` : "Las diferencias van creciendo: la regla tiene n² o n · (algo)."],
      workedSolution: [...pasos([[R.kind === "linear" ? `Crece ${R.a} en cada figura` : "Las diferencias van creciendo", "mira la tabla"]], `${ruleText(R)}`), `Comprobación con la figura 3: ${evalText(R, 3)}`], errorSignatures: [], params: { rule, check: {} }, estimatedSeconds: 60,
    };
  },
});

defineFamily({
  id: "PAT.predict", skillIds: ["PAT.predict"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ a: level === 2 ? r.pick(["0.25", "0.5", "0.75", "1.5"]) : String(r.int(2, 9)), b: level === 2 ? r.pick(["1.5", "2", "0.5"]) : String(r.int(1, 12)), n: r.int(10, level === 3 ? 100 : 30) }),
  build: ({ a, b, n }) => {
    const A = dq(a), B = dq(b);
    const term = (k: number) => B.add(A.mul(q(k)));
    const ans = term(n);
    return {
      prompt: `Una secuencia empieza ${[1, 2, 3, 4].map((k) => t(term(k))).join("; ")}; … y sigue creciendo del mismo modo. ¿Cuál es el término número ${n}?`, interaction: "number", answer: numSpec(ans, "decimal"),
      hints: [`Crece ${t(A)} en cada término. Término n = ${t(B)} + ${t(A)} · n.`], workedSolution: pasos([[`Regla: ${t(B)} + ${t(A)}n`, `crece ${t(A)} en cada término`], [`${t(A)} · ${n} = ${t(A.mul(q(n)))}`, `sustituye n por ${n}`], [`${t(B)} + ${t(A.mul(q(n)))} = ${t(ans)}`, "suma el valor fijo"]], t(ans)),
      errorSignatures: sigs(ans, [["CAL_ARITHMETIC", term(1).add(A.mul(q(n)))], ["CAL_ARITHMETIC", A.mul(q(n))]]), params: { a, b, n, check: { answer: `${c(B)}+${c(A)}*${n}` } }, estimatedSeconds: 40,
    };
  },
});

defineFamily({
  id: "PAT.inverse", skillIds: ["PAT.inverse"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ a: level >= 2 ? r.pick(["0.75", "0.5", "1.25"]) : String(r.int(2, 9)), b: level >= 2 ? r.pick(["1.5", "2", "3"]) : String(r.int(1, 15)), n: r.int(3, 30) }),
  build: ({ a, b, n }) => {
    const A = dq(a), B = dq(b), V = B.add(A.mul(q(n)));
    const ans = q(n);
    return {
      prompt: `Una plataforma de juegos cobra ${t(B)} € fijos más ${t(A)} € por partida. ¿Cuántas partidas cuestan exactamente ${t(V)} €?`, interaction: "number", answer: numSpec(ans, "integer"),
      hints: ["Quita primero la parte fija y después divide entre el precio de cada partida."], workedSolution: [...pasos([[`${t(V)} − ${t(B)} = ${t(V.sub(B))}`, "quita la parte fija"], [`${t(V.sub(B))} : ${t(A)} = ${n}`, "divide entre el precio de cada partida"]], `${n} ${plural(n, "partida", "partidas")}`), `Comprobación: ${t(B)} + ${t(A)} · ${n} = ${t(V)}`],
      errorSignatures: sigs(ans, [["READ_WRONG_DATA", V.div(A)], ["COM_MISSING_STEP", V.div(A)]]), params: { a, b, n, check: { answer: `(${c(V)}-${c(B)})/${c(A)}` } }, estimatedSeconds: 40,
    };
  },
});

defineFamily({
  id: "PAT.possible", skillIds: ["PAT.possible"], levels: [2, 3], variants: ["even", "rect", "decimal", "square"],
  sample: (r, _l, variant) => {
    const possible = r.chance(0.5);
    if (variant === "even") { const a = 2 * r.int(1, 3), b = 2 * r.int(1, 4), n = r.int(5, 30); return { a, b, n, possible }; }
    if (variant === "rect") return { n: r.int(4, 15), possible, off: r.int(1, 7) };
    if (variant === "square") { const n = r.int(4, 14); return { n, possible, off: r.int(1, 2 * n) }; }
    return { n: r.int(3, 12), possible, off: r.pick(["0.1", "0.2", "0.3", "0.4", "0.6"]) };
  },
  // Parts are identical whether or not the value is possible, so the payload never reveals the answer.
  build: (p, _l, variant) => {
    const possible = p.possible as boolean;
    const yn = yesNo(possible);
    const possiblePart = { id: "possible", label: "¿Es posible?", interaction: "choice" as const, points: 1, choices: yn.choices, spec: yn.spec };
    const reasonPart = (correct: string, wrongs: string[]) => {
      const ch = choices(seeded(p), { text: correct }, wrongs.map((x) => ({ text: x })));
      return { id: "reason", label: "¿Por qué?", interaction: "choice" as const, points: 1, choices: ch.choices, spec: ch.spec };
    };
    const figurePart = (n: number | null) => ({ id: "n", label: "¿Qué figura? (escribe 0 si no hay ninguna)", interaction: "number" as const, points: 1, spec: numSpec(q(n ?? 0), "integer") });

    if (variant === "even") {
      const { a, b, n } = p as { a: number; b: number; n: number };
      const V = a * n + b + (possible ? 0 : 1);
      const ok = `(${V} − ${b}) : ${a} da un número entero`, even = "Todas las figuras tienen un número par de sillas";
      return {
        prompt: `La figura n tiene ${a}n + ${b} sillas. ¿Puede haber una figura con exactamente ${V} sillas?`, interaction: "steps",
        parts: [possiblePart, reasonPart(possible ? ok : even, [possible ? even : ok, `${V} es demasiado grande`, `${V} es un número primo`]), figurePart(possible ? n : null)],
        hints: ["Prueba la operación inversa: resta y después divide. ¿El resultado es un número entero?"], workedSolution: possible ? pasos([[`${V} − ${b} = ${V - b}`, "quita la parte fija"], [`${V - b} : ${a} = ${n}`, "es un número entero"]], `sí, es la figura ${n}`) : pasos([[`${a}n y ${b} son pares`, "par + par = par"], [`${V} es impar`, "no puede ser un total posible"]], "no existe esa figura"),
        errorSignatures: [], params: { ...p, check: { n: possible ? `(${V}-${b})/${a}` : "(0)" } }, estimatedSeconds: 60,
      };
    }
    if (variant === "square") {
      const n = p.n as number;
      const off = Math.max(1, Math.min(2 * n, Math.round(Number(p.off)) || 1));
      const lo = n * n, hi = (n + 1) * (n + 1);
      const V = possible ? lo : lo + off;
      return {
        prompt: `La figura n es un cuadrado de n · n baldosas. ¿Puede una figura tener exactamente ${V} baldosas?`, interaction: "steps",
        parts: [
          possiblePart,
          { id: "fig", label: `Figura más grande con como máximo ${V} baldosas`, interaction: "number" as const, points: 1, spec: numSpec(q(n), "integer") },
          { id: "lo", label: "Baldosas de esa figura", interaction: "number" as const, points: 1, spec: numSpec(q(lo), "integer") },
          { id: "hi", label: "Baldosas de la figura siguiente", interaction: "number" as const, points: 1, spec: numSpec(q(hi), "integer") },
        ],
        hints: ["Calcula los cuadrados cercanos: n · n. ¿El número cae justo en uno de ellos o entre dos?"],
        workedSolution: possible
          ? pasos([[`√${V} = ${n}`, "la raíz cuadrada es un número entero"], `Comprobación: ${n} · ${n} = ${V}`], `sí, es la figura ${n}`)
          : pasos([[`${n} · ${n} = ${lo}`, `figura ${n}`], [`${n + 1} · ${n + 1} = ${hi}`, `figura ${n + 1}`], [`${lo} < ${V} < ${hi}`, `${V} no es un cuadrado perfecto: queda entre dos figuras`]], "no, ninguna figura tiene esas baldosas"),
        errorSignatures: [], params: { n, possible, off, check: { fig: `(${n})`, lo: `${n}*${n}`, hi: `${n + 1}*${n + 1}` } }, estimatedSeconds: 70,
      };
    }
    if (variant === "rect") {
      const { n, off } = p as { n: number; off: number };
      const lo = n * (n + 1), hi = (n + 1) * (n + 2);
      const V = possible ? lo : Math.min(lo + off, hi - 1);
      return {
        prompt: `La figura n es un rectángulo con n filas y n + 1 columnas. ¿Hay alguna figura con exactamente ${V} piezas?`, interaction: "steps",
        parts: [
          possiblePart,
          { id: "fig", label: `Figura más grande con como máximo ${V} piezas`, interaction: "number" as const, points: 1, spec: numSpec(q(n), "integer") },
          { id: "lo", label: "Piezas de esa figura", interaction: "number" as const, points: 1, spec: numSpec(q(lo), "integer") },
          { id: "hi", label: "Piezas de la figura siguiente", interaction: "number" as const, points: 1, spec: numSpec(q(hi), "integer") },
        ],
        hints: ["Calcula las figuras cercanas a ese valor: n · (n + 1)."], workedSolution: possible ? pasos([[`${n} · ${n + 1} = ${V}`, "coincide con una figura"]], `sí, es la figura ${n}`) : pasos([[`${n} · ${n + 1} = ${lo}`, `figura ${n}`], [`${n + 1} · ${n + 2} = ${hi}`, `figura ${n + 1}`], [`${lo} < ${V} < ${hi}`, "queda entre dos figuras consecutivas"]], "no hay ninguna figura con esas piezas"),
        errorSignatures: [], params: { ...p, check: { fig: `(${n})`, lo: `${n}*${n + 1}`, hi: `${n + 1}*${n + 2}` } }, estimatedSeconds: 70,
      };
    }
    const { n, off } = p as { n: number; off: string };
    const F = dq("1.5"), A = dq("0.75");
    const V = F.add(A.mul(q(n))).add(possible ? Q.ZERO : dq(off));
    const ok = `(${t(V)} − 1,50) : 0,75 da un número entero`, notWhole = "El número de partidas no sería un número entero";
    return {
      prompt: `Una plataforma cobra 1,50 € fijos más 0,75 € por partida. ¿Se pueden pagar exactamente ${t(V)} €?`, interaction: "steps",
      parts: [possiblePart, reasonPart(possible ? ok : notWhole, [possible ? notWhole : ok, "Cuesta demasiado", "0,75 € no se puede multiplicar"]), { ...figurePart(possible ? n : null), label: "¿Cuántas partidas? (escribe 0 si es imposible)" }],
      hints: ["Resta los 1,50 € fijos y divide entre 0,75 €."], workedSolution: possible ? pasos([[`${t(V)} − 1,50 = ${t(V.sub(F))}`, "quita la parte fija"], [`${t(V.sub(F))} : 0,75 = ${n}`, "es un número entero"]], `sí, ${n} ${plural(n, "partida", "partidas")}`) : pasos([[`${t(V)} − 1,50 = ${t(V.sub(F))}`, "quita la parte fija"], [`${t(V.sub(F))} : 0,75 = ${t(V.sub(F).div(A))}`, "no es un número entero"]], "imposible"),
      errorSignatures: [], params: { ...p, check: { n: possible ? `(${c(V)}-${c(F)})/${c(A)}` : "(0)" } }, estimatedSeconds: 70,
    };
  },
});

/** Alternating sums 1 − 2 + 3 − 4 + …: table, rule for even and odd amounts, prediction, check by pairs and justification. */
const altValue = (k: number) => (k % 2 === 0 ? -k / 2 : (k + 1) / 2);
const altOp = (k: number) => Array.from({ length: k }, (_, i) => i + 1).map((x, i) => (i === 0 ? String(x) : `${x % 2 === 0 ? "−" : "+"} ${x}`)).join(" ");
const altCheck = (k: number) => Array.from({ length: k }, (_, i) => `${i % 2 === 0 ? "+" : "-"}${i + 1}`).join("").replace(/^\+/, "");

defineFamily({
  id: "PAT.alt", skillIds: ["PAT.rule", "PAT.table"], levels: [2, 3], variants: ["alternating"], minDistinct: 20,
  sample: (r, level) => {
    const lo = level === 2 ? 3 : 10, hi = level === 2 ? 8 : 25;
    return { odd: 2 * r.int(lo, hi) + 1, even: 2 * r.int(lo + 1, hi + 1) };
  },
  build: ({ odd, even }) => {
    const A = odd as number, B = even as number;
    const tableRows = [
      ["Operación", ...[1, 2, 3, 4, 5, 6].map(altOp)],
      ["Resultado", "1", "−1", "?", "?", "?", "?"],
      ["¿Par o impar?", ...[1, 2, 3, 4, 5, 6].map((k) => (k % 2 ? "impar" : "par"))],
    ];
    const ruleEven = choices(seeded({ A, B, k: "e" }), { text: "−(cantidad : 2): negativo" }, [
      { text: "cantidad : 2: positivo", tag: "CON_SIGN" }, { text: "−(cantidad + 1) : 2: negativo" }, { text: "(cantidad + 1) : 2: positivo", tag: "CON_SIGN" }]);
    const ruleOdd = choices(seeded({ A, B, k: "o" }), { text: "(cantidad + 1) : 2: positivo" }, [
      { text: "cantidad : 2: positivo" }, { text: "−(cantidad + 1) : 2: negativo", tag: "CON_SIGN" }, { text: "(cantidad − 1) : 2: positivo" }]);
    const just = choices(seeded({ A, B, k: "j" }), { text: `La cantidad es par: hay ${B / 2} parejas y cada una vale −1` }, [
      { text: "La cantidad es par, así que el resultado es positivo", tag: "CON_SIGN" },
      { text: "La cantidad es par: sobra el último número, que suma", tag: "CON_SIGN" },
      { text: `El resultado es ${B} : 2 porque el último número es positivo` }]);
    const parts: GeneratedPart[] = [
      ...[3, 4, 5, 6].map((k) => ({ id: `r${k}`, label: `Resultado con ${k} números`, interaction: "number" as const, points: 1, spec: numSpec(q(altValue(k)), "integer") })),
      { id: "ruleEven", label: "Describe con palabras la regla: si la cantidad de números es par, el resultado es…", interaction: "choice", points: 2, choices: ruleEven.choices, spec: ruleEven.spec },
      { id: "ruleOdd", label: "Y si la cantidad de números es impar, el resultado es…", interaction: "choice", points: 2, choices: ruleOdd.choices, spec: ruleOdd.spec },
      { id: "predOdd", label: `Usa tu regla para predecir el resultado con ${A} números`, interaction: "number", points: 2, spec: numSpec(q(altValue(A)), "integer") },
      { id: "predEven", label: `Usa tu regla para predecir el resultado con ${B} números`, interaction: "number", points: 2, spec: numSpec(q(altValue(B)), "integer") },
      { id: "pairs", label: `Compruébalo: agrupa (1 − 2) + (3 − 4) + … y cada pareja vale −1. ¿Cuántas parejas hay con ${B} números?`, interaction: "number", points: 1, spec: numSpec(q(B / 2), "integer") },
      { id: "why", label: `Justifica tu respuesta usando la regla: ¿por qué con ${B} números el resultado es −${B / 2}?`, interaction: "choice", points: 2, choices: just.choices, spec: just.spec },
    ];
    const sg = [
      ...[3, 4, 5, 6].flatMap((k) => sigs(q(altValue(k)), [["CON_SIGN", q(-altValue(k))]], `r${k}`)),
      ...sigs(q(altValue(A)), [["CON_SIGN", q(-altValue(A))], ["CAL_ARITHMETIC", q((A - 1) / 2)]], "predOdd"),
      ...sigs(q(altValue(B)), [["CON_SIGN", q(B / 2)], ["CAL_ARITHMETIC", q(-B / 2 - 1)]], "predEven"),
      ...ruleEven.sigs.map((x) => ({ ...x, partId: "ruleEven" })), ...ruleOdd.sigs.map((x) => ({ ...x, partId: "ruleOdd" })), ...just.sigs.map((x) => ({ ...x, partId: "why" })),
    ];
    return {
      prompt: "Mira la suma alternada 1 − 2 + 3 − 4 + 5 − … Completa la tabla con el resultado de sumar cada cantidad de números. Después busca la regla.",
      visual: { kind: "table", header: ["Cantidad", "1", "2", "3", "4", "5", "6"], rows: tableRows }, interaction: "steps", parts,
      hints: ["Suma de izquierda a derecha, un número cada vez.", "Agrupa por parejas: (1 − 2) + (3 − 4) + … ¿Cuánto vale cada pareja?"],
      workedSolution: [
        ...pasos([
          ["1 − 2 = −1; −1 + 3 = 2; 2 − 4 = −2; −2 + 5 = 3; 3 − 6 = −3", "tabla: 1, −1, 2, −2, 3, −3"],
          ["Cantidad par: cada pareja (1 − 2), (3 − 4)… vale −1", "el resultado es −(cantidad : 2)"],
          ["Cantidad impar: queda un número positivo sin pareja", "el resultado es (cantidad + 1) : 2"],
          [`(${A} + 1) : 2 = ${(A + 1) / 2}`, `${A} números es impar`],
          [`−(${B} : 2) = −${B / 2}`, `${B} números es par`],
        ], `con ${A} números, ${(A + 1) / 2}; con ${B} números, −${B / 2}`),
        `Comprobación: ${B} : 2 = ${B / 2} parejas y ${B / 2} · (−1) = −${B / 2}`,
      ],
      errorSignatures: sg,
      params: { odd: A, even: B, check: { r3: altCheck(3), r4: altCheck(4), r5: altCheck(5), r6: altCheck(6), predOdd: `(${A}+1)/2`, predEven: `0-${B}/2`, pairs: `${B}/2` } },
      estimatedSeconds: 300,
    };
  },
});
