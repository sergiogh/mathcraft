import { defineFamily } from "../registry";
import { Q, q, m, numSpec, sigs, c, t, choices, Reject, seeded, pasos } from "./helpers";

defineFamily({
  id: "NAT.tables", skillIds: ["NAT.tables"], levels: [1, 2, 3], variants: ["product", "missing", "divide"], minDistinct: 60,
  sample: (r, level) => {
    const hi = level === 1 ? 10 : 12;
    return { a: r.int(2, hi), b: r.int(2, 12) };
  },
  build: ({ a, b }, _l, variant) => {
    const p = a * b;
    if (variant === "missing") {
      const ans = q(b);
      return {
        prompt: `Halla el factor que falta.`, math: m.row(a, m.op("·"), m.blank(), m.op("="), p), interaction: "number", answer: numSpec(ans, "integer"),
        hints: [`¿Qué número de grupos de ${a} da ${p}?`], workedSolution: pasos([[`${a} · ${b} = ${p}`, "busca en la tabla del " + a]], `${b}`),
        errorSignatures: sigs(ans, [["READ_WRONG_OPERATION", q(p - a)]]), params: { a, b, check: { answer: c(b) } }, estimatedSeconds: 5,
      };
    }
    if (variant === "divide") {
      const ans = q(b);
      return {
        prompt: `Divide.`, math: m.row(p, m.op(":"), a), interaction: "number", answer: numSpec(ans, "integer"),
        hints: [`Piensa: ${a} · ? = ${p}`], workedSolution: pasos([[`${a} · ${b} = ${p}`, "la división deshace la multiplicación"], `${p} : ${a} = ${b}`], `${b}`),
        errorSignatures: sigs(ans, [["READ_WRONG_OPERATION", q(p - a)]]), params: { a, b, check: { answer: `${p}/${a}` } }, estimatedSeconds: 5,
      };
    }
    const ans = q(p);
    return {
      prompt: `Multiplica.`, math: m.row(a, m.op("·"), b), interaction: "number", answer: numSpec(ans, "integer"),
      hints: [`${a} · ${b} significa ${a} grupos de ${b}.`], workedSolution: pasos([[`${a} · ${b} = ${p}`, `${a} grupos de ${b}`]], `${p}`),
      errorSignatures: sigs(ans, [["READ_WRONG_OPERATION", q(a + b)]]), params: { a, b, check: { answer: `${a}*${b}` } }, estimatedSeconds: 4,
    };
  },
});

defineFamily({
  id: "NAT.mental", skillIds: ["NAT.mental"], levels: [1, 2, 3], variants: ["add", "sub"],
  sample: (r, level, variant) => {
    if (level === 1) return { a: r.int(11, 89), b: r.int(11, 49) };
    if (level === 2) {
      // near-round numbers: 98 + 37
      const round = r.pick([100, 200, 300, 50, 150]);
      return { a: round - r.int(1, 3), b: r.int(12, 89) };
    }
    const a = r.int(300, 999), b = r.int(120, variant === "sub" ? a - 50 : 899);
    return { a, b };
  },
  build: ({ a, b }, level, variant) => {
    if (variant === "sub") {
      let x = a, y = b;
      if (x < y) [x, y] = [y, x];
      if (x === y) throw new Reject("zero");
      const ans = q(x - y);
      const roundY = Math.round(y / 10) * 10;
      return {
        prompt: `Calcúlalo mentalmente.`, math: m.row(x, m.op("−"), y), interaction: "number", answer: numSpec(ans, "integer"),
        hints: [`Resta ${roundY} primero y luego ajusta ${roundY - y > 0 ? roundY - y : y - roundY}.`],
        workedSolution: pasos([[`${x} − ${roundY} = ${x - roundY}`, "resta primero el número redondo"], roundY > y ? [`${x - roundY} + ${roundY - y} = ${x - y}`, "devuelve lo que te pasaste"] : [`${x - roundY} − ${y - roundY} = ${x - y}`, "resta lo que faltaba"]], `${x - y}`),
        errorSignatures: sigs(ans, [["CAL_ARITHMETIC", q(x - y + 10)], ["CAL_ARITHMETIC", q(x - y - 10)], ["READ_WRONG_OPERATION", q(x + y)]]),
        params: { x, y, level, check: { answer: `${x}-${y}` } }, estimatedSeconds: 8,
      };
    }
    const ans = q(a + b);
    const round = Math.round(a / 10) * 10;
    const diff = round - a;
    return {
      prompt: `Calcúlalo mentalmente.`, math: m.row(a, m.op("+"), b), interaction: "number", answer: numSpec(ans, "integer"),
      hints: diff ? [`${a} es ${round} ${diff > 0 ? "menos" : "más"} ${Math.abs(diff)}.`] : [`Suma primero las decenas y luego las unidades.`],
      workedSolution: pasos(diff ? [[`${a} + ${b} = ${round} + ${b - diff}`, `${a} es ${round} ${diff > 0 ? "menos" : "más"} ${Math.abs(diff)}: pásalo al otro sumando`], `${round} + ${b - diff} = ${a + b}`] : [[`${a} + ${b} = ${a + b}`, "suma decenas y unidades"]], `${a + b}`),
      errorSignatures: sigs(ans, [["CAL_ARITHMETIC", q(a + b + 10)], ["CAL_ARITHMETIC", q(a + b - 10)]]),
      params: { a, b, check: { answer: `${a}+${b}` } }, estimatedSeconds: 7,
    };
  },
});

defineFamily({
  id: "NAT.decompose", skillIds: ["NAT.decompose"], levels: [1, 2, 3], variants: ["place", "distributive"],
  sample: (r, level, variant) =>
    variant === "place"
      ? { n: level === 1 ? r.int(101, 999) : r.int(1001, 9999), k: r.int(1, 2) }
      : { a: r.int(3, 9), b: r.int(12, level === 3 ? 99 : 49), k: 0 },
  build: (p, _l, variant) => {
    if (variant === "place") {
      const n = p.n as number;
      const digits = String(n).split("").map(Number);
      const places = digits.map((d, i) => d * 10 ** (digits.length - 1 - i));
      const hide = Math.min(p.k as number, places.length - 1);
      if (places[hide] === 0) throw new Reject("zero place");
      const ans = q(places[hide]!);
      const row = places.flatMap((v, i) => (i === 0 ? [] : [m.op("+")]).concat(i === hide ? [m.blank()] : [m.num(v)]));
      return {
        prompt: `Completa la descomposición.`, math: m.row(n, m.op("="), ...row), interaction: "number", answer: numSpec(ans, "integer"),
        hints: [`Fíjate en la cifra de esa posición y en su valor posicional.`], workedSolution: pasos([[`${n} = ${places.filter(Boolean).join(" + ")}`, "cada cifra vale según su posición"]], `${places[hide]}`),
        errorSignatures: sigs(ans, [["CON_DEC_SCALE", q(digits[hide]!)]]), params: { n, hide, check: { answer: c(places[hide]!) } }, estimatedSeconds: 10,
      };
    }
    const a = p.a as number, b = p.b as number;
    const tens = Math.floor(b / 10) * 10, ones = b % 10;
    if (ones === 0) throw new Reject("no ones");
    const ans = q(ones);
    return {
      prompt: `Completa para descomponer la multiplicación.`, math: m.row(a, m.op("·"), b, m.op("="), a, m.op("·"), tens, m.op("+"), a, m.op("·"), m.blank()),
      interaction: "number", answer: numSpec(ans, "integer"), hints: [`${b} = ${tens} + ?`],
      workedSolution: pasos([[`${b} = ${tens} + ${ones}`, "descompón el segundo factor"], [`${a} · ${b} = ${a * tens} + ${a * ones} = ${a * b}`, "propiedad distributiva"]], `${ones}`),
      errorSignatures: sigs(ans, [["CAL_ARITHMETIC", q(a * ones)]]), params: { a, b, check: { answer: c(ones) } }, estimatedSeconds: 12,
    };
  },
});

defineFamily({
  id: "NAT.mul", skillIds: ["NAT.mul"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) =>
    level === 1 ? { a: r.int(12, 99), b: r.int(2, 9) } : level === 2 ? { a: r.int(12, 99), b: r.pick([11, 12, 15, 20, 21, 25, r.int(13, 19)]) } : { a: r.int(101, 499), b: r.int(12, 39) },
  build: ({ a, b }) => {
    const ans = q(a * b);
    const bt = Math.floor(b / 10) * 10, bo = b % 10;
    return {
      prompt: `Multiplica. Usa papel si quieres.`, math: m.row(a, m.op("·"), b), interaction: "number", answer: numSpec(ans, "integer"),
      hints: [bt && bo ? `Descompón ${b} en ${bt} + ${bo}.` : `Multiplica cifra a cifra y lleva.`],
      workedSolution: pasos(bt && bo ? [[`${a} · ${bt} = ${a * bt}`, `parte de las decenas de ${b}`], [`${a} · ${bo} = ${a * bo}`, "parte de las unidades"], [`${a * bt} + ${a * bo} = ${a * b}`, "suma las dos partes"]] : [[`${a} · ${b} = ${a * b}`, "multiplica cifra a cifra y lleva"]], `${a * b}`),
      errorSignatures: sigs(ans, [["CAL_ARITHMETIC", bt && bo ? q(a * bt + bo) : null], ["CAL_ARITHMETIC", q(a * b + 10)], ["CAL_ARITHMETIC", q(a * b - 10)]]),
      params: { a, b, check: { answer: `${a}*${b}` } }, estimatedSeconds: 30,
    };
  },
});

defineFamily({
  id: "NAT.divide", skillIds: ["NAT.divide"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) =>
    level === 1 ? { d: r.int(2, 9), qt: r.int(11, 40) } : level === 2 ? { d: r.int(11, 25), qt: r.int(11, 60) } : { d: r.int(12, 48), qt: r.int(101, 300) },
  build: ({ d, qt }) => {
    const n = d * qt;
    const ans = q(qt);
    return {
      prompt: `Divide. Usa papel si quieres.`, math: m.row(n, m.op(":"), d), interaction: "number", answer: numSpec(ans, "integer"),
      hints: [`Estima primero: ${d} · ? ≈ ${n}.`, `Comprueba tu respuesta: cociente · ${d} debe dar ${n}.`],
      workedSolution: [...pasos([[`${n} : ${d} = ${qt}`, "divide cifra a cifra"]], `${qt}`), `Comprobación: ${qt} · ${d} = ${n}`],
      errorSignatures: sigs(ans, [["CAL_ARITHMETIC", q(qt + 1)], ["CAL_ARITHMETIC", q(qt - 1)], ["CAL_ARITHMETIC", qt >= 100 ? q(Math.floor(qt / 10)) : null]]),
      params: { d, qt, check: { answer: `${n}/${d}` } }, estimatedSeconds: 40,
    };
  },
});

defineFamily({
  id: "NAT.remainder", skillIds: ["NAT.remainder"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r, level) => {
    const d = level === 1 ? r.int(3, 9) : r.int(11, 29);
    const qt = level === 1 ? r.int(5, 30) : level === 2 ? r.int(10, 99) : r.int(100, 999);
    return { d, qt, rem: r.int(0, d - 1) };
  },
  build: ({ d, qt, rem }) => {
    const n = d * qt + rem;
    return {
      prompt: `Haz la división larga. Escribe el cociente y el resto.`, math: m.row(n, m.op(":"), d), interaction: "qr",
      answer: { kind: "quotientRemainder", quotient: String(qt), remainder: String(rem), divisor: String(d) },
      hints: [`El resto debe ser menor que ${d}.`, `Comprobación: ${d} · cociente + resto = ${n}.`],
      workedSolution: [...pasos([[`${n} : ${d} = ${qt}, resto ${rem}`, `el resto es menor que ${d}`]], `cociente ${qt} y resto ${rem}`), `Comprobación: ${d} · ${qt} + ${rem} = ${n}`],
      errorSignatures: [{ tag: "CAL_ARITHMETIC", candidate: { quotient: String(qt - 1), remainder: String(rem + d) } }],
      params: { d, qt, rem, check: {} }, estimatedSeconds: 60,
    };
  },
});

defineFamily({
  id: "NAT.estimate", skillIds: ["NAT.estimate"], levels: [1, 2, 3], variants: ["estimate", "inverse"],
  sample: (r, level) => ({ a: level === 1 ? r.int(21, 99) : r.int(101, 999), b: level === 3 ? r.int(21, 99) : r.int(3, 9) }),
  build: ({ a, b }, _l, variant) => {
    if (variant === "inverse") {
      const p = a * b;
      const ans = q(a);
      return {
        prompt: `${a} · ${b} = ${p}. Úsalo para responder sin dividir.`, math: m.row(p, m.op(":"), b), interaction: "number", answer: numSpec(ans, "integer"),
        hints: [`La división deshace la multiplicación.`], workedSolution: pasos([[`${a} · ${b} = ${p}`, "dato del enunciado"], [`${p} : ${b} = ${a}`, "la división deshace la multiplicación"]], `${a}`),
        errorSignatures: sigs(ans, [["READ_WRONG_OPERATION", q(p * b)]]), params: { a, b, check: { answer: `${p}/${b}` } }, estimatedSeconds: 10,
      };
    }
    const rnd = (x: number) => { const mag = 10 ** (String(x).length - 1); return Math.round(x / mag) * mag; };
    const est = rnd(a) * rnd(b);
    const rr = (s: number) => ({ text: String(s) });
    const ch = choices(seeded({ a, b }), rr(est), [rr(est * 10), rr(est / 10), rr(rnd(a) + rnd(b))].filter((x) => Number.isInteger(Number(x.text))));
    return {
      prompt: `¿Cuál es la mejor estimación? Redondea primero cada número.`, math: m.row(a, m.op("·"), b), interaction: "choice",
      choices: ch.choices, answer: ch.spec, errorSignatures: ch.sigs,
      hints: [`Redondea ${a} a ${rnd(a)} y ${b} a ${rnd(b)}.`], workedSolution: [...pasos([[`${a} ≈ ${rnd(a)} y ${b} ≈ ${rnd(b)}`, "redondea cada número"], [`${rnd(a)} · ${rnd(b)} = ${est}`, "multiplica los redondeados"]], `${est}`), `Comprobación: valor exacto ${a} · ${b} = ${a * b}`],
      params: { a, b, check: {} }, estimatedSeconds: 15,
    };
  },
});

export { Q, t };
