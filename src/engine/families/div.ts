import { defineFamily, Reject } from "../registry";
import { factorize, gcdN, isPrime, lcmN } from "@/math/numtheory";
import { q, m, numSpec, sigs, choices, seeded, yesNo, plural, pasos } from "./helpers";
import type { Rng } from "../prng";

const SMALL_PRIMES = [2, 3, 5, 7, 11, 13];

function composite(r: Rng, max: number, minFactors = 2): number {
  for (let i = 0; i < 100; i++) {
    let n = 1;
    const k = r.int(minFactors, minFactors + 3);
    for (let j = 0; j < k; j++) n *= r.pick(SMALL_PRIMES.slice(0, max > 200 ? 6 : 4));
    if (n >= 12 && n <= max) return n;
  }
  throw new Reject("composite");
}

const supText = (e: number) => (e === 1 ? "" : String(e).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join(""));
const factorText = (n: number) => factorize(BigInt(n)).map((f) => `${f.prime}${supText(f.exp)}`).join(" · ");

defineFamily({
  id: "DIV.multiples", skillIds: ["DIV.multiples"], levels: [1, 2, 3], variants: ["isMultiple", "divisors"], minDistinct: 15,
  sample: (r, level, variant) => {
    if (variant === "isMultiple") { const d = r.int(3, level === 1 ? 9 : 15); const yes = r.chance(0.5); const n = d * r.int(4, 20) + (yes ? 0 : r.int(1, d - 1)); return { d, n }; }
    return { d: 0, n: composite(r, level === 1 ? 60 : level === 2 ? 150 : 300) };
  },
  build: ({ d, n }, _l, variant) => {
    if (variant === "isMultiple") {
      const yes = n % d === 0;
      const yn = yesNo(yes);
      return {
        prompt: `¿Es ${n} múltiplo de ${d}?`, interaction: "truefalse", choices: yn.choices, answer: yn.spec,
        hints: [`Divide ${n} entre ${d}: ¿hay resto?`],
        workedSolution: pasos([[`${n} : ${d} = ${Math.floor(n / d)}, resto ${n % d}`, yes ? "el resto es 0" : "el resto no es 0"], yes ? `${n} = ${d} · ${n / d}` : `${n} = ${d} · ${Math.floor(n / d)} + ${n % d}`], yes ? `sí, ${n} es múltiplo de ${d}` : `no, ${n} no es múltiplo de ${d}`),
        errorSignatures: [], params: { d, n, check: {} }, estimatedSeconds: 10,
      };
    }
    const all = Array.from({ length: n }, (_, i) => i + 1).filter((x) => n % x === 0);
    const r = seeded({ n });
    const nonDiv = r.sample(Array.from({ length: Math.min(n - 1, 20) }, (_, i) => i + 2).filter((x) => n % x !== 0), 3);
    const divs = r.sample(all.filter((x) => x > 1 && x < n), 3);
    if (divs.length < 2 || nonDiv.length < 2) throw new Reject("few");
    const opts = r.shuffle([...divs, ...nonDiv]);
    const cs = opts.map((x, i) => ({ id: `c${i + 1}`, text: String(x) }));
    return {
      prompt: `Selecciona todos los divisores de ${n}.`, interaction: "multi", choices: cs,
      answer: { kind: "choice", choiceIds: cs.filter((c) => n % Number(c.text) === 0).map((c) => c.id), exactSet: true },
      hints: ["Un divisor divide al número sin dejar resto."], workedSolution: pasos(all.filter((x) => x * x <= n).map((x) => `${x} · ${n / x} = ${n}`), `divisores de ${n}: ${all.join(", ")}`),
      errorSignatures: [], params: { n, check: {} }, estimatedSeconds: 25,
    };
  },
});

const RULE: Record<number, string> = {
  2: "Termina en 0, 2, 4, 6 u 8",
  3: "La suma de sus cifras es múltiplo de 3",
  5: "Termina en 0 o 5",
  9: "La suma de sus cifras es múltiplo de 9",
  10: "Termina en 0",
};
/** Typical wrong rule for each divisor (digit-sum vs last-digit mix-ups). */
const WRONG_RULE: Record<number, string> = {
  2: "La suma de sus cifras es par",
  3: "Su última cifra es múltiplo de 3",
  5: "La suma de sus cifras es múltiplo de 5",
  9: "Su última cifra es 9",
  10: "Termina en 0 o 5",
};

defineFamily({
  id: "DIV.rules", skillIds: ["DIV.rules"], levels: [1, 2, 3], variants: ["standard", "justify"],
  sample: (r, level, variant) => {
    const lo = level === 1 ? 100 : 1000, hi = level === 1 ? 999 : level === 2 ? 9999 : 99999;
    if (variant !== "justify") return { n: r.int(lo, hi), d: 0 };
    const d = r.pick([2, 3, 5, 9, 10]);
    const yes = r.chance(0.5);
    let n = r.int(lo, hi);
    if (yes) n -= n % d; else if (n % d === 0) n += 1;
    // a multiple of 3 that is not a multiple of 9 (and vice versa) makes the 3 / 9 mix-up visible
    return { n: Math.max(n, lo), d };
  },
  build: ({ n, d }, _l, variant) => {
    const digits = String(n).split("").map(Number);
    const digitSum = digits.reduce((s, x) => s + x, 0);
    const sumTxt = `${digits.join(" + ")} = ${digitSum}`;
    if (variant === "justify") {
      const yes = n % d === 0;
      const yn = yesNo(yes);
      const ch = choices(seeded({ n, d }), { text: RULE[d]! }, [
        { text: WRONG_RULE[d]! },
        ...Object.entries(RULE).filter(([k]) => Number(k) !== d).map(([, text]) => ({ text })),
      ]);
      const why = d === 2 || d === 5 || d === 10 ? `Última cifra: ${n % 10}` : sumTxt;
      return {
        prompt: `¿Es ${n} divisible entre ${d}? Responde y justifica tu respuesta eligiendo la regla de divisibilidad correcta.`, interaction: "steps",
        parts: [
          { id: "divisible", label: `¿${n} es divisible entre ${d}?`, interaction: "choice", points: 1, choices: yn.choices, spec: yn.spec },
          { id: "rule", label: `¿Qué regla se usa para el ${d}?`, interaction: "choice", points: 1, choices: ch.choices, spec: ch.spec },
        ],
        hints: ["Criterios: 2 → acaba en cifra par; 3 → la suma de las cifras es múltiplo de 3; 5 → acaba en 0 o en 5; 9 → la suma de las cifras es múltiplo de 9; 10 → acaba en 0."],
        workedSolution: pasos([
          [why, RULE[d]!],
          `${n} : ${d} = ${Math.floor(n / d)}, resto ${n % d}`,
          ...(d === 3 || d === 9 ? ["Ojo: la regla del " + d + " se fija en la suma de las cifras, no en la última cifra"] : d === 2 || d === 5 || d === 10 ? ["Ojo: la regla del " + d + " se fija en la última cifra, no en la suma de las cifras"] : []),
        ], yes ? `sí, ${n} es divisible entre ${d}` : `no, ${n} no es divisible entre ${d}`),
        errorSignatures: [], params: { n, d, check: {} }, estimatedSeconds: 40,
      };
    }
    const ds = [2, 3, 5, 9, 10];
    const cs = ds.map((x) => ({ id: `d${x}`, text: String(x) }));
    const yes = ds.filter((x) => n % x === 0);
    if (yes.length === 0) cs.push({ id: "none", text: "Ninguno de ellos" });
    return {
      prompt: `¿Cuáles de estos números dividen a ${n} de forma exacta? Selecciona todos los que lo hagan.`, interaction: "multi", choices: cs,
      answer: { kind: "choice", choiceIds: yes.length ? yes.map((x) => `d${x}`) : ["none"], exactSet: true },
      hints: [`Criterios: 2 → acaba en cifra par; 3 → la suma de las cifras es múltiplo de 3; 5 → acaba en 0 o en 5; 9 → la suma de las cifras es múltiplo de 9; 10 → acaba en 0.`],
      workedSolution: pasos([
        [`Última cifra: ${n % 10}`, "mira los criterios del 2, 5 y 10"],
        [`Suma de las cifras: ${sumTxt}`, "mira los criterios del 3 y 9"],
      ], yes.length ? `${n} es divisible entre ${yes.join(", ")}` : `${n} no es divisible entre ninguno de ellos`),
      errorSignatures: [], params: { n, check: {} }, estimatedSeconds: 30,
    };
  },
});

defineFamily({
  id: "DIV.primes", skillIds: ["DIV.primes"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    const hi = level === 1 ? 50 : level === 2 ? 100 : 200;
    const traps = [51, 57, 87, 91, 49, 39, 77, 119, 133, 161].filter((x) => x <= hi);
    const xs = new Set<number>();
    while (xs.size < 3) { const x = r.int(11, hi); if (isPrime(BigInt(x))) xs.add(x); }
    while (xs.size < 6) xs.add(level >= 2 && traps.length && r.chance(0.6) ? r.pick(traps) : r.int(4, hi));
    return { xs: r.shuffle([...xs]) };
  },
  build: ({ xs }) => {
    const arr = xs as number[];
    const cs = arr.map((x, i) => ({ id: `c${i + 1}`, text: String(x) }));
    const primes = cs.filter((c) => isPrime(BigInt(c.text)));
    return {
      prompt: "Selecciona todos los números primos.", interaction: "multi", choices: cs, answer: { kind: "choice", choiceIds: primes.map((p) => p.id), exactSet: true },
      hints: ["Un número primo tiene exactamente dos divisores: 1 y él mismo. Prueba a dividir entre 2, 3, 5, 7, 11, 13."],
      workedSolution: pasos(arr.map((x): [string, string] => (isPrime(BigInt(x)) ? [`${x}`, "solo tiene dos divisores: 1 y él mismo"] : [`${x} = ${factorText(x)}`, "tiene más divisores, no es primo"])), `primos: ${arr.filter((x) => isPrime(BigInt(x))).join(", ")}`),
      errorSignatures: [], params: { xs, check: {} }, estimatedSeconds: 40,
    };
  },
});

/** Division ladder of a prime factorization, one line per division. */
const ladder = (n: number): [string, string][] => {
  const out: [string, string][] = [];
  let cur = n;
  for (const f of factorize(BigInt(n))) for (let k = 0; k < f.exp; k++) { const p = Number(f.prime); out.push([`${cur} : ${p} = ${cur / p}`, `${p} es primo y divide a ${cur}`]); cur /= p; }
  return out;
};

defineFamily({
  id: "DIV.factor", skillIds: ["DIV.factor"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => ({ n: composite(r, level === 1 ? 100 : level === 2 ? 1000 : 10000, level === 3 ? 3 : 2) }),
  build: ({ n }) => ({
    prompt: `Descompón ${n} en factores primos. Escribe el resultado con potencias, por ejemplo 2³ · 3².`, interaction: "factorization",
    answer: { kind: "factorization", factors: factorize(BigInt(n)).map((f) => ({ prime: f.prime.toString(), exp: f.exp })) },
    hints: ["Divide entre el menor primo que sirva, una y otra vez: 2, 3, 5, 7… Al final, agrupa los factores repetidos en potencias."],
    workedSolution: pasos([...ladder(n), [`${n} = ${factorize(BigInt(n)).flatMap((f) => Array<number>(f.exp).fill(Number(f.prime))).join(" · ")}`, "los factores de la columna de divisores"]], `${n} = ${factorText(n)}`),
    errorSignatures: [], params: { n, check: {} }, estimatedSeconds: 45,
  }),
});

const gcdLcm = (id: string, kind: "gcd" | "lcm", count: 2 | 3) =>
  defineFamily({
    id, skillIds: [id], levels: [1, 2, 3], variants: ["standard"],
    sample: (r, level) => {
      for (let i = 0; i < 100; i++) {
        const g = level === 1 ? r.pick([2, 3, 4, 5, 6]) : r.pick([2, 3, 4, 6, 8, 9, 12, 1]);
        const xs = Array.from({ length: count }, () => g * r.int(2, level === 3 ? 30 : 12));
        if (new Set(xs).size !== count) continue;
        const l = Number(lcmN(xs.map(BigInt)));
        if (l > 1000 || Math.max(...xs) > (level === 1 ? 60 : level === 2 ? 200 : 1000)) continue;
        return { xs };
      }
      throw new Reject("gcd sampling");
    },
    build: ({ xs }) => {
      const arr = (xs as number[]).map(BigInt);
      const g = gcdN(arr), l = lcmN(arr);
      const ans = q(kind === "gcd" ? g : l);
      const label = kind === "gcd" ? "m.c.d. (máximo común divisor)" : "m.c.m. (mínimo común múltiplo)";
      return {
        prompt: `Calcula el ${label} de ${arr.join(", ")}.`, interaction: "number", answer: numSpec(ans, "integer"),
        hints: [kind === "gcd" ? "Descompón cada número en factores primos y toma los primos comunes con el menor exponente." : "Descompón cada número en factores primos y toma todos los primos con el mayor exponente."],
        workedSolution: pasos([...arr.map((x) => `${x} = ${factorText(Number(x))}`), [`${kind === "gcd" ? "m.c.d." : "m.c.m."}(${arr.join(", ")})`, kind === "gcd" ? "factores comunes con el menor exponente" : "factores comunes y no comunes con el mayor exponente"]], `${ans}`),
        errorSignatures: sigs(ans, [["CON_GCD_LCM_SWAP", q(kind === "gcd" ? l : g)], ["CAL_ARITHMETIC", q(arr.reduce((a, b) => a * b, 1n))]]),
        params: { xs, check: { answer: `(${ans})` } }, estimatedSeconds: 45,
      };
    },
  });

gcdLcm("DIV.gcd2", "gcd", 2);
gcdLcm("DIV.gcd3", "gcd", 3);
gcdLcm("DIV.lcm2", "lcm", 2);
gcdLcm("DIV.lcm3", "lcm", 3);

defineFamily({
  id: "DIV.choose", skillIds: ["DIV.choose"], levels: [1, 2, 3], variants: ["lights", "lots", "tiles", "buses", "cyclists", "rope"],
  sample: (r) => {
    const g = r.pick([2, 3, 4, 6, 12]);
    const a = g * r.int(2, 9), b = g * r.int(2, 9);
    if (a === b) throw new Reject("eq");
    return { a, b };
  },
  build: ({ a, b }, _l, variant) => {
    const g = Number(gcdN([BigInt(a), BigInt(b)])), l = Number(lcmN([BigInt(a), BigInt(b)]));
    const isLcm = variant === "lights" || variant === "buses" || variant === "cyclists";
    const ctx = {
      lights: `Dos luces de faro parpadean cada ${a} y cada ${b} segundos. Acaban de parpadear a la vez. ¿Cuántos segundos pasarán hasta que vuelvan a parpadear juntas?`,
      buses: `Un barco sale del puerto cada ${a} minutos y otro cada ${b} minutos. Los dos salen a las 9:00. ¿Cuántos minutos pasarán hasta que vuelvan a salir juntos?`,
      cyclists: `Dos ciclistas dan una vuelta al circuito cada ${a} y cada ${b} minutos. Salen juntos de la meta. ¿Cuántos minutos pasarán hasta que coincidan de nuevo en la meta?`,
      lots: `Tienes ${a} lápices y ${b} gomas. Quieres hacer el mayor número posible de paquetes iguales sin que sobre nada. ¿Cuántos paquetes son?`,
      tiles: `Un rectángulo mide ${a} cm por ${b} cm. Quieres cubrirlo con cuadrados iguales lo más grandes posible. ¿Cuánto mide el lado de cada cuadrado, en cm?`,
      rope: `Tienes dos cuerdas de ${a} cm y ${b} cm. Quieres cortarlas en trozos iguales, lo más largos posible, sin que sobre nada. ¿Cuántos cm mide cada trozo?`,
    }[variant as "lights"];
    const ans = q(isLcm ? l : g);
    const strat = yesNo(isLcm, ["m.c.m.", "m.c.d."]);
    const extra = variant === "lots" ? [`Cada paquete: ${a / g} ${plural(a / g, "lápiz", "lápices")} y ${b / g} ${plural(b / g, "goma", "gomas")}`]
      : variant === "rope" ? [`Salen ${a / g} trozos de la primera cuerda y ${b / g} de la segunda`] : [];
    return {
      prompt: ctx!, interaction: "steps",
      parts: [
        { id: "strategy", label: "¿Qué herramienta encaja con este problema?", interaction: "choice", points: 1, choices: strat.choices, spec: strat.spec },
        { id: "result", label: "Respuesta", interaction: "number", points: 2, spec: numSpec(ans, "integer") },
      ],
      hints: [isLcm ? "Buscas un tiempo que sea múltiplo de los dos números." : "Buscas un número que divida exactamente a los dos."],
      workedSolution: pasos([
        [`${a} = ${factorText(a)}`, "descompongo en factores primos"], `${b} = ${factorText(b)}`,
        [`${isLcm ? "m.c.m." : "m.c.d."}(${a}, ${b}) = ${ans}`, isLcm ? "es un múltiplo de los dos: factores comunes y no comunes con el mayor exponente" : "divide a los dos: factores comunes con el menor exponente"],
        ...extra,
      ], `${ans}`),
      errorSignatures: [
        ...sigs(ans, [["CON_GCD_LCM_SWAP", q(isLcm ? g : l)]], "result"),
        { tag: "CON_GCD_LCM_SWAP" as const, candidate: [isLcm ? "no" : "yes"], partId: "strategy" },
      ],
      params: { a, b, check: { result: `(${ans})` } }, estimatedSeconds: 90,
    };
  },
});

void m; void choices;
