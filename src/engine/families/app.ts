import { defineFamily, Reject, type GeneratedPart } from "../registry";
import { gcdN, lcmN } from "@/math/numtheory";
import { Q, q, numSpec, sigs, c, t, choices, seeded, yesNo, randDec, dq, plural, pasos } from "./helpers";
import type { ErrorSignature } from "../types";

const money = (x: Q) => `${t(x)} €`;
const numPart = (id: string, label: string, v: Q, points = 1, unit?: string, carry?: GeneratedPart["carry"]): GeneratedPart => ({
  id, label, interaction: "number", points, unit, spec: numSpec(v, v.isInteger() ? "any" : "decimal", unit), carry,
});

const PLACES = ["museo de ciencias", "acuario", "castillo", "planetario", "jardín botánico"];

defineFamily({
  id: "APP.data", skillIds: ["APP.data", "APP.multistep"], levels: [1, 2, 3], variants: ["museum"],
  sample: (r, level) => ({ s: r.int(12, 30), ticket: level === 1 ? String(r.int(3, 9)) : r.pick(["4.5", "5.5", "6.5", "7.5", "3.25"]), k: r.int(2, 6), h: r.int(2, 5), place: r.int(0, PLACES.length - 1) }),
  build: (p, level) => {
    const s = p.s as number, T = dq(p.ticket as string), k = p.k as number, h = p.h as number;
    const B = q(s * k), perBus = q(k), each = T.add(perBus);
    const total = each.mul(q(s)), frac = B.div(total), fr = `${frac.n}/${frac.d}`;
    const data = [{ id: "students", text: `${s} alumnos` }, { id: "ticket", text: `${money(T)} por entrada` }, { id: "bus", text: `${money(B)} por el autobús` }, { id: "hours", text: `${h} horas` }];
    const irr = choices(seeded({ ...p, k: "irr" }), { text: `${h} horas` }, data.filter((d) => d.id !== "hours").map((d) => ({ text: d.text, tag: "READ_WRONG_DATA" as const })));
    const sense = choices(seeded({ ...p, k: "sense" }), { text: `Sí: ${s} · ${t(each)} € = ${t(total)} €, que es ${s} · ${t(T)} € + ${money(B)}` }, [
      { text: `No: cada alumno debería pagar menos que la entrada, ${money(T)}` },
      { text: "Sí: porque el resultado tiene decimales" },
      { text: `No: ${s} · ${t(each)} € no coincide con ${s} · ${t(T)} € + ${money(B)}` }]);
    const parts: GeneratedPart[] = [
      ...(level <= 2 ? [{ id: "data", label: "¿Qué datos necesitas? Marca todos.", interaction: "multi" as const, points: 1, choices: data, spec: { kind: "choice" as const, choiceIds: ["students", "ticket", "bus"], exactSet: true } }] : [{ id: "irrelevant", label: "¿Qué dato no necesitas?", interaction: "choice" as const, points: 1, choices: irr.choices, spec: irr.spec }]),
      numPart("bus", "Coste del autobús por alumno (€)", perBus, 1, "€"),
      numPart("each", "Total por alumno (€)", each, 1, "€", { from: "bus", op: "add", operand: T.toJSON() }),
      numPart("total", "Coste total de la excursión (€)", total, 1, "€"),
      { id: "frac", label: "¿Qué fracción del total es el autobús? (fracción irreducible)", interaction: "fraction", points: 1, spec: numSpec(frac, "reducedFraction") },
      numPart("verify", `Comprobación: ${s} · tu total por alumno = ? (€)`, total, 1, "€", { from: "each", op: "mul", operand: q(s).toJSON() }),
      { id: "sense", label: "¿Tiene sentido el resultado?", interaction: "choice", points: 1, choices: sense.choices, spec: sense.spec },
    ];
    const sg: ErrorSignature[] = [
      ...sigs(perBus, [["READ_WRONG_DATA", B.div(T)], ["READ_WRONG_OPERATION", B.mul(q(s))]], "bus"),
      ...sigs(each, [["COM_MISSING_STEP", perBus], ["COM_MISSING_STEP", T]], "each"),
      ...sigs(total, [["COM_MISSING_STEP", B], ["COM_MISSING_STEP", T.mul(q(s))], ["READ_WRONG_DATA", each]], "total"),
      ...sigs(frac, [["READ_WRONG_DATA", B.div(T.mul(q(s)))], ["READ_WRONG_DATA", T.mul(q(s)).div(total)]], "frac"),
      ...irr.sigs.map((x) => ({ ...x, partId: "irrelevant" })), ...sense.sigs.map((x) => ({ ...x, partId: "sense" })),
    ];
    return {
      prompt: `${s} alumnos visitan el ${PLACES[p.place as number]}. Cada entrada cuesta ${money(T)} y el autobús cuesta ${money(B)} en total. La visita dura ${h} horas. ¿Cuánto paga cada alumno por todo? Comprueba tus resultados y explica si tienen sentido.`,
      interaction: "steps", parts, hints: ["¿Qué busco? El coste por alumno. ¿Qué datos necesito?", `El autobús se reparte entre ${s} alumnos: ${money(B)} : ${s}, no entre el precio de la entrada.`],
      workedSolution: [
        ...pasos([
          [`Las ${h} horas no hacen falta`, "es el dato que no necesito"],
          [`${money(B)} : ${s} = ${money(perBus)}`, `el autobús se reparte entre los ${s} alumnos`],
          [`${t(T)} + ${t(perBus)} = ${money(each)}`, "entrada + autobús por alumno"],
          [`${s} · ${t(each)} = ${money(total)}`, "coste total de la excursión"],
          [`${t(B)} : ${t(total)} = ${fr}`, "fracción del total que es el autobús, simplificada"],
        ], `${money(each)} por alumno, ${money(total)} en total; el autobús es ${fr} del total`),
        `Comprobación: ${s} · ${t(each)} = ${t(total)} = ${s} · ${t(T)} + ${t(B)}. Tiene sentido: coincide.`,
      ],
      errorSignatures: sg, params: { ...p, check: { bus: `${s * k}/${s}`, each: `${c(T)}+${s * k}/${s}`, total: `${s}*${c(T)}+${s * k}`, frac: `${s * k}/(${s}*${c(T)}+${s * k})`, verify: `${s}*${c(T)}+${s * k}` } }, estimatedSeconds: 240,
    };
  },
});

defineFamily({
  id: "APP.operation", skillIds: ["APP.operation"], levels: [1, 2, 3], variants: ["share", "groups", "difference", "combine"],
  sample: (r) => ({ a: r.int(3, 12), b: r.int(4, 25), name: r.pick(["Leo", "Ana", "Sam", "Noa", "Iker", "Lucía"]) }),
  build: (p, _l, variant) => {
    const { a, b } = p as { a: number; b: number };
    const name = p.name as string;
    const cases = {
      share: { prompt: `Se reparten ${a * b} pegatinas a partes iguales entre ${a} amigos. ¿Cuántas pegatinas recibe cada amigo?`, op: "División :", ans: q(b), chk: `${a * b}/${a}`, wrong: q(a * b * a) },
      groups: { prompt: `Hay ${a} cajas con ${b} lápices en cada una. ¿Cuántos lápices hay en total?`, op: "Multiplicación ·", ans: q(a * b), chk: `${a}*${b}`, wrong: q(a + b) },
      difference: { prompt: `${name} tiene ${a + b} cartas y regala algunas. Ahora tiene ${b}. ¿Cuántas cartas ha regalado ${name}?`, op: "Resta −", ans: q(a), chk: `${a + b}-${b}`, wrong: q(a + 2 * b) },
      combine: { prompt: `Una clase tiene ${a + 10} chicas y ${b} chicos. ¿Cuántos alumnos hay?`, op: "Suma +", ans: q(a + 10 + b), chk: `${a + 10}+${b}`, wrong: q(Math.abs(a + 10 - b)) },
    } as const;
    const k = cases[variant as keyof typeof cases];
    const ch = choices(seeded(p), { text: k.op }, ["División :", "Multiplicación ·", "Resta −", "Suma +"].filter((x) => x !== k.op).map((x) => ({ text: x, tag: "READ_WRONG_OPERATION" as const })));
    return {
      prompt: k.prompt, interaction: "steps",
      parts: [
        { id: "op", label: "¿Qué operación lo resuelve?", interaction: "choice", points: 1, choices: ch.choices, spec: ch.spec },
        numPart("result", "Respuesta", k.ans, 1),
      ],
      hints: ["Pregúntate: ¿estoy repartiendo, repitiendo, comparando o juntando?"], workedSolution: pasos([[`${k.chk.replace("*", " · ").replace("/", " : ").replace("-", " − ").replace("+", " + ")} = ${k.ans}`, k.op]], t(k.ans)),
      errorSignatures: [...ch.sigs.map((s) => ({ ...s, partId: "op" })), ...sigs(k.ans, [["READ_WRONG_OPERATION", k.wrong]], "result")],
      params: { ...p, check: { result: k.chk } }, estimatedSeconds: 45,
    };
  },
});

defineFamily({
  id: "APP.units", skillIds: ["APP.units"], levels: [1, 2, 3], variants: ["rope", "ribbon"],
  sample: (r, level) => ({ piece: level === 1 ? r.pick(["0.5", "0.25", "1.5"]) : r.pick(["0.45", "0.35", "0.15", "0.75", "1.25"]), n: r.int(4, 20) }),
  build: (p, _l, variant) => {
    const P = dq(p.piece as string), n = p.n as number, L = P.mul(q(n));
    if ((L.decimalScale() ?? 0) > 2) throw new Reject("scale");
    const unit = yesNo(true, ["trozos", "metros"]);
    const ch = choices(seeded(p), { text: "trozos" }, [{ text: "metros", tag: "COM_UNIT" as const }, { text: "metros cuadrados", tag: "COM_UNIT" as const }]);
    void unit;
    return {
      prompt: `Una ${variant === "rope" ? "cuerda" : "cinta"} de ${t(L)} m de largo se corta en trozos de ${t(P)} m cada uno. ¿Cuántos trozos salen?`, interaction: "steps",
      parts: [numPart("count", "Resultado", q(n), 2), { id: "unit", label: "Unidad de la respuesta", interaction: "choice", points: 1, choices: ch.choices, spec: ch.spec }, numPart("verify", `Comprobación: trozos · ${t(P)} m = ? m`, L, 1, "m", { from: "count", op: "mul", operand: P.toJSON() })],
      hints: [`¿Cuántas veces cabe ${t(P)} en ${t(L)}?`], workedSolution: [...pasos([[`${t(L)} : ${t(P)} = ${n}`, "cuántas veces cabe cada trozo en el total"]], `${n} trozos`), `Comprobación: ${n} · ${t(P)} = ${t(L)} m`],
      errorSignatures: [...sigs(q(n), [["CON_DEC_SCALE", q(n * 10)], ["CON_DEC_SCALE", Q.of(n, 10)], ["READ_WRONG_OPERATION", L.mul(P)]], "count"), ...ch.sigs.map((s) => ({ ...s, partId: "unit" }))],
      params: { ...p, check: { count: `${c(L)}/${c(P)}`, verify: `${n}*${c(P)}` } }, estimatedSeconds: 90,
    };
  },
});

defineFamily({
  id: "APP.estimate", skillIds: ["APP.estimate"], levels: [1, 2, 3], variants: ["standard"],
  sample: (r) => ({ price: randDec(r, 2, 9.5, 49.95).toJSON(), n: r.int(3, 9) }),
  build: (p) => {
    const P = Q.fromJSON(p.price as never), n = p.n as number;
    const near = Math.round(P.toNumber());
    const exact = P.mul(q(n));
    const est = near * n;
    const ch = choices(seeded(p), { text: `unos ${est} €` }, [{ text: `unos ${est * 10} €`, tag: "CON_DEC_SCALE" as const }, { text: `unos ${Math.round(est / 10)} €`, tag: "CON_DEC_SCALE" as const }, { text: `unos ${near + n} €`, tag: "READ_WRONG_OPERATION" as const }]);
    return {
      prompt: `Un colegio encarga ${n} libros a ${money(P)} cada uno. Primero estima y después calcula el coste exacto.`, interaction: "steps",
      parts: [{ id: "estimate", label: "Estimación", interaction: "choice", points: 1, choices: ch.choices, spec: ch.spec }, numPart("exact", "Coste exacto (€)", exact, 2, "€")],
      hints: [`Redondea ${money(P)} a ${near} €.`], workedSolution: pasos([[`${near} · ${n} = ${est} €`, "estimación: redondea el precio"], [`${t(P)} · ${n} = ${money(exact)}`, "coste exacto"]], `${money(exact)}; se parece a la estimación de ${est} €`),
      errorSignatures: [...ch.sigs.map((s) => ({ ...s, partId: "estimate" })), ...sigs(exact, [["CON_DEC_SCALE", exact.mul(q(10))], ["CON_DEC_SCALE", exact.div(q(10))]], "exact")],
      params: { ...p, check: { exact: `${c(P)}*${n}` } }, estimatedSeconds: 90,
    };
  },
});

const GOODS: [string, string][] = [["cuaderno", "cuadernos"], ["bolígrafo", "bolígrafos"], ["carpeta", "carpetas"], ["rotulador", "rotuladores"]];

defineFamily({
  id: "APP.multistep", skillIds: ["APP.multistep"], levels: [1, 2, 3], variants: ["shopping", "minibus"],
  sample: (r) => ({ n1: r.int(2, 5), n2: r.int(2, 4), p1: randDec(r, 2, 0.8, 3.95).toJSON(), p2: randDec(r, 1, 0.5, 2.5).toJSON(), note: r.pick([10, 20]), g1: r.int(0, 3), g2: r.int(0, 3), students: r.int(25, 95), seats: r.pick([8, 9, 12, 14, 16]) }),
  build: (p, _l, variant) => {
    if (variant === "minibus") {
      const { students, seats } = p as { students: number; seats: number };
      const qt = Math.floor(students / seats), rem = students % seats;
      if (rem === 0) throw new Reject("exact");
      return {
        prompt: `${students} alumnos van de excursión en microbuses de ${seats} plazas cada uno. ¿Cuántos microbuses hacen falta para que todos tengan asiento?`, interaction: "steps",
        parts: [
          { id: "div", label: `${students} : ${seats}`, interaction: "qr", points: 1, spec: { kind: "quotientRemainder", quotient: String(qt), remainder: String(rem), divisor: String(seats) } },
          numPart("buses", "Microbuses necesarios", q(qt + 1), 2),
        ],
        hints: ["¿Qué pasa con los alumnos del resto?"], workedSolution: pasos([[`${students} = ${seats} · ${qt} + ${rem}`, "división con resto"], [`${rem} ${plural(rem, "alumno todavía necesita", "alumnos todavía necesitan")} asiento`, "el resto necesita otro microbús"], `${qt} + 1 = ${qt + 1}`], `${qt + 1} microbuses`),
        errorSignatures: sigs(q(qt + 1), [["CON_REMAINDER", q(qt)]], "buses"), params: { ...p, check: { buses: `(${qt + 1})` } }, estimatedSeconds: 90,
      };
    }
    const P1 = Q.fromJSON(p.p1 as never), P2 = Q.fromJSON(p.p2 as never), { n1, n2, note } = p as { n1: number; n2: number; note: number };
    const [, pl1] = GOODS[p.g1 as number]!; const [, pl2] = GOODS[((p.g2 as number) === (p.g1 as number) ? (p.g1 as number) + 1 : (p.g2 as number)) % 4]!;
    const s1 = P1.mul(q(n1)), s2 = P2.mul(q(n2)), total = s1.add(s2);
    if (total.cmp(q(note)) >= 0) throw new Reject("note");
    const change = q(note).sub(total);
    return {
      prompt: `Compras ${n1} ${pl1} a ${money(P1)} cada uno y ${n2} ${pl2} a ${money(P2)} cada uno. Pagas con ${note} €. ¿Cuánto te devuelven?`, interaction: "steps",
      parts: [numPart("s1", `Subtotal de ${pl1} (€)`, s1, 1, "€"), numPart("s2", `Subtotal de ${pl2} (€)`, s2, 1, "€"), numPart("total", "Total (€)", total, 1, "€"), numPart("change", "Cambio (€)", change, 1, "€", { from: "total", op: "rsub", operand: q(note).toJSON() })],
      hints: ["Primero los subtotales, después el total y por último el cambio."], workedSolution: [...pasos([[`${n1} · ${t(P1)} = ${t(s1)}`, "subtotal de lo primero"], [`${n2} · ${t(P2)} = ${t(s2)}`, "subtotal de lo segundo"], [`${t(s1)} + ${t(s2)} = ${t(total)}`, "total"], [`${note} − ${t(total)} = ${t(change)}`, "lo que pagas menos el total"]], `${t(change)} €`), `Comprobación: ${t(total)} + ${t(change)} = ${note}`],
      errorSignatures: sigs(change, [["COM_MISSING_STEP", total]], "change"), params: { ...p, check: { s1: `${c(P1)}*${n1}`, s2: `${c(P2)}*${n2}`, total: `${c(P1)}*${n1}+${c(P2)}*${n2}`, change: `${note}-(${c(P1)}*${n1}+${c(P2)}*${n2})` } }, estimatedSeconds: 150,
    };
  },
});

defineFamily({
  id: "APP.sharing", skillIds: ["APP.sharing"], levels: [1, 2, 3], variants: ["lots", "lights"],
  sample: (r) => { const g = r.pick([4, 6, 8, 12]); const x = r.int(2, 7), y = r.int(2, 7); if (x === y) throw new Reject("eq"); return { a: g * x, b: g * y }; },
  build: ({ a, b }, _l, variant) => {
    const g = Number(gcdN([BigInt(a), BigInt(b)])), l = Number(lcmN([BigInt(a), BigInt(b)]));
    const strat = yesNo(variant === "lights", ["m.c.m.", "m.c.d."]);
    if (variant === "lights") {
      return {
        prompt: `Dos luces parpadean cada ${a} y cada ${b} segundos. Ahora parpadean a la vez. ¿Cuándo volverán a parpadear a la vez y cuántas veces habrá parpadeado la primera hasta entonces?`, interaction: "steps",
        parts: [{ id: "strategy", label: "Estrategia", interaction: "choice", points: 1, choices: strat.choices, spec: strat.spec }, numPart("time", "Segundos hasta que coinciden", q(l), 1), numPart("flashes", "Parpadeos de la primera luz", q(l / a), 1, undefined, { from: "time", op: "div", operand: q(a).toJSON() })],
        hints: ["Un instante en que parpadean las dos es un múltiplo común."], workedSolution: pasos([[`m.c.m.(${a}, ${b}) = ${l} s`, "primer instante común: el mínimo común múltiplo"], [`${l} : ${a} = ${l / a}`, "parpadeos de la primera luz"]], `coinciden a los ${l} s; la primera parpadea ${l / a} veces`),
        errorSignatures: sigs(q(l), [["CON_GCD_LCM_SWAP", q(g)], ["CAL_ARITHMETIC", q(a * b)]], "time"), params: { a, b, check: { time: `(${l})`, flashes: `${l}/${a}` } }, estimatedSeconds: 120,
      };
    }
    return {
      prompt: `Tienes ${a} lápices y ${b} gomas. Haces el mayor número posible de lotes idénticos sin que sobre nada. ¿Cuántos lotes salen y qué lleva cada uno?`, interaction: "steps",
      parts: [{ id: "strategy", label: "Estrategia", interaction: "choice", points: 1, choices: strat.choices, spec: strat.spec }, numPart("packs", "Número de lotes", q(g), 1), numPart("pencils", "Lápices por lote", q(a / g), 1, undefined, { from: "packs", op: "rdiv", operand: q(a).toJSON() }), numPart("erasers", "Gomas por lote", q(b / g), 1, undefined, { from: "packs", op: "rdiv", operand: q(b).toJSON() })],
      hints: ["El número de lotes tiene que dividir a las dos cantidades."], workedSolution: pasos([[`m.c.d.(${a}, ${b}) = ${g}`, "el mayor número de lotes sin que sobre nada"], [`${a} : ${g} = ${a / g}`, "lápices por lote"], [`${b} : ${g} = ${b / g}`, "gomas por lote"]], `${g} lotes con ${a / g} lápices y ${b / g} gomas`),
      errorSignatures: sigs(q(g), [["CON_GCD_LCM_SWAP", q(l)]], "packs"), params: { a, b, check: { packs: `(${g})`, pencils: `${a}/${g}`, erasers: `${b}/${g}` } }, estimatedSeconds: 120,
    };
  },
});

defineFamily({
  id: "APP.prices", skillIds: ["APP.prices"], levels: [1, 2, 3], variants: ["bottle", "unitprice"],
  sample: (r) => {
    // unit prices generated first, so pack prices are exact (backwards generation)
    const nA = r.int(2, 6), nB = r.int(7, 12);
    const uA = Q.of(r.int(30, 120), 100), uB = Q.of(r.int(30, 120), 100);
    return { L: r.pick(["1.5", "2", "0.75", "1.25", "2.5"]), f: r.pick([[2, 5], [1, 4], [3, 5], [1, 2], [3, 4]]), nA, nB, pA: uA.mul(q(nA)).toJSON(), pB: uB.mul(q(nB)).toJSON() };
  },
  build: (p, _l, variant) => {
    if (variant === "bottle") {
      const L = dq(p.L as string), [a, b] = p.f as [number, number];
      const used = L.mul(Q.of(a, b)), left = L.sub(used);
      if ((used.decimalScale() ?? 9) > 3) throw new Reject("scale");
      return {
        prompt: `Una botella contiene ${t(L)} litros. Se bebe ${a}/${b} del contenido. ¿Cuántos litros se han bebido y cuántos quedan?`, interaction: "steps",
        parts: [numPart("used", "Litros bebidos", used, 1, "L"), numPart("left", "Litros que quedan", left, 1, "L", { from: "used", op: "rsub", operand: L.toJSON() }), numPart("verify", "Comprobación: bebido + resto = ? L", L, 1, "L")],
        hints: [`${a}/${b} de ${t(L)} = ${t(L)} : ${b} · ${a}.`], workedSolution: [...pasos([[`${t(L)} : ${b} · ${a} = ${t(used)}`, `${a}/${b} de ${t(L)}`], [`${t(L)} − ${t(used)} = ${t(left)}`, "lo que queda"]], `se beben ${t(used)} L y quedan ${t(left)} L`), `Comprobación: ${t(used)} + ${t(left)} = ${t(L)}`],
        errorSignatures: sigs(used, [["READ_WRONG_OPERATION", L.div(Q.of(a, b))]], "used"), params: { ...p, check: { used: `${c(L)}*${a}/${b}`, left: `${c(L)}-${c(L)}*${a}/${b}`, verify: c(L) } }, estimatedSeconds: 100,
      };
    }
    const { nA, nB } = p as { nA: number; nB: number };
    const pA = Q.fromJSON(p.pA as never), pB = Q.fromJSON(p.pB as never);
    const uA = pA.div(q(nA)), uB = pB.div(q(nB));
    if (!uA.isFiniteDecimal() || !uB.isFiniteDecimal() || (uA.decimalScale() ?? 9) > 3 || (uB.decimalScale() ?? 9) > 3 || uA.eq(uB)) throw new Reject("unit price");
    const ch = choices(seeded(p), { text: uA.cmp(uB) < 0 ? "Pack A" : "Pack B" }, [{ text: uA.cmp(uB) < 0 ? "Pack B" : "Pack A", tag: "READ_WRONG_DATA" as const }, { text: "Cuestan lo mismo por yogur" }]);
    return {
      prompt: `El pack A tiene ${nA} yogures por ${money(pA)}. El pack B tiene ${nB} yogures por ${money(pB)}. ¿Cuál es más barato por yogur?`, interaction: "steps",
      parts: [numPart("uA", "Precio por yogur en A (€)", uA, 1, "€"), numPart("uB", "Precio por yogur en B (€)", uB, 1, "€"), { id: "best", label: "Más barato por yogur", interaction: "choice", points: 1, choices: ch.choices, spec: ch.spec }],
      hints: ["Divide cada precio entre el número de yogures."], workedSolution: pasos([[`A: ${t(pA)} : ${nA} = ${t(uA)} €`, "precio por yogur"], [`B: ${t(pB)} : ${nB} = ${t(uB)} €`, "precio por yogur"], [`${t(uA)} ${uA.cmp(uB) < 0 ? "<" : ">"} ${t(uB)}`, "compara los precios por yogur"]], `el pack ${uA.cmp(uB) < 0 ? "A" : "B"} es más barato`),
      errorSignatures: ch.sigs.map((s) => ({ ...s, partId: "best" })), params: { ...p, check: { uA: `${c(pA)}/${nA}`, uB: `${c(pB)}/${nB}` } }, estimatedSeconds: 100,
    };
  },
});
