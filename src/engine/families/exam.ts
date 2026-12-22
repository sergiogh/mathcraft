import { defineFamily, type GeneratedPart } from "../registry";
import { q, numSpec, sigs, t, c, choices, seeded, yesNo, dq, pasos } from "./helpers";

/** §8.1 B: n rows · (n + 1) columns investigation — table, rule, inverse, possibility with reason. Part points in hundredths of the 1,5 slot. */
defineFamily({
  id: "PAT.investigation", skillIds: ["PAT.rule", "PAT.table", "PAT.inverse", "PAT.possible"], levels: [2, 3], variants: ["rect"], minDistinct: 10,
  sample: (r) => ({ n: r.int(6, 15), gapOff: r.int(1, 7) }),
  build: ({ n, gapOff }) => {
    const v = (k: number) => k * (k + 1);
    const m = Math.min(n - 2, 9);
    const target = v(m) + Math.min(gapOff, 2 * (m + 1) - 1);
    const yn = yesNo(false);
    const rs = choices(seeded({ n, gapOff }), { text: `${v(m)} < ${target} < ${v(m + 1)}: está entre dos figuras consecutivas` }, [{ text: `${target} es un número par` }, { text: `${target} es demasiado grande` }, { text: "La regla solo funciona para n pequeños" }]);
    const parts: GeneratedPart[] = [
      ...[1, 2, 3, 4, 5].map((k) => ({ id: `t${k}`, label: `Figura ${k}`, interaction: "number" as const, points: 8, spec: numSpec(q(v(k)), "integer") })),
      { id: "rule", label: "Regla de la figura n", interaction: "expression", points: 40, spec: { kind: "expression", grammar: "quadraticN", canonicalCoefficients: [q(0), q(1), q(1)].map((x) => x.toJSON()) } },
      { id: "inverse", label: `¿Qué figura tiene ${v(n)} piezas?`, interaction: "number", points: 30, spec: numSpec(q(n), "integer") },
      { id: "possible", label: `¿Hay alguna figura con exactamente ${target} piezas?`, interaction: "choice", points: 10, choices: yn.choices, spec: yn.spec },
      { id: "reason", label: "¿Por qué?", interaction: "choice", points: 30, choices: rs.choices, spec: rs.spec },
    ];
    return {
      prompt: "La figura n es un rectángulo de piezas con n filas y n + 1 columnas.", interaction: "steps", parts,
      hints: ["Cuenta filas · columnas en cada figura."],
      workedSolution: pasos([
        ["Figuras 1–5: 1 · 2, 2 · 3, 3 · 4, 4 · 5, 5 · 6 = 2, 6, 12, 20, 30", "filas · columnas en cada figura"],
        ["Regla: n(n + 1)", "n filas y n + 1 columnas"],
        [`${n} · ${n + 1} = ${v(n)}`, `la figura ${n} tiene ${v(n)} piezas`],
        [`${v(m)} < ${target} < ${v(m + 1)}`, "queda entre dos figuras consecutivas"],
      ], `ninguna figura tiene exactamente ${target} piezas`),
      errorSignatures: [], params: { n, gapOff, check: { ...Object.fromEntries([1, 2, 3, 4, 5].map((k) => [`t${k}`, `${k}*${k + 1}`])), inverse: `(${n})` } }, estimatedSeconds: 420,
    };
  },
});

type TripP = Record<string, unknown>;
const sampleTrip = (r: { pick: <T>(xs: T[]) => T; int: (a: number, b: number) => number }): TripP => ({ s: r.pick([16, 20, 24, 25, 30]), price: r.pick(["6.5", "7.5", "8.5", "5.5", "9.5"]), busPer: r.pick(["3.5", "4.5", "4", "5.5", "2.5"]), h: r.int(2, 5) });

/** Trip problem. Basic form: the exam's five parts (points 2/4/4/5/5). Full form adds total, fraction of the total and a sense check. */
function buildTrip(p: TripP, full: boolean) {
  const s = p.s as number, P = dq(p.price as string), bp = dq(p.busPer as string), h = p.h as number;
  const B = bp.mul(q(s)), act = P.mul(q(s)), each = P.add(bp);
  const total = each.mul(q(s)), frac = B.div(total);
  const data = choices(seeded(p), { text: `${h} horas` }, [{ text: `${s} alumnos`, tag: "READ_WRONG_DATA" }, { text: `${t(P)} € por persona`, tag: "READ_WRONG_DATA" }, { text: `${t(B)} € el autobús`, tag: "READ_WRONG_DATA" }]);
  const sense = choices(seeded({ ...p, k: "sense" }), { text: `Sí: ${s} · ${t(each)} € = ${t(total)} €, que es ${t(act)} € + ${t(B)} €` }, [
    { text: `No: cada persona debería pagar menos que la actividad, ${t(P)} €` },
    { text: "Sí: porque el resultado tiene decimales" },
    { text: `No: ${s} · ${t(each)} € no coincide con ${t(act)} € + ${t(B)} €` }]);
  const fr = `${frac.n}/${frac.d}`;
  const num = (id: string, label: string, v: ReturnType<typeof q>, points: number, carry?: GeneratedPart["carry"]): GeneratedPart => ({ id, label, interaction: "number", points, unit: "€", spec: numSpec(v, "decimal", "€"), carry });
  const parts: GeneratedPart[] = [
    { id: "irrelevant", label: "¿Qué dato no necesitas?", interaction: "choice", points: 2, choices: data.choices, spec: data.spec },
    num("activity", "Coste de la actividad para todo el grupo (€)", act, full ? 3 : 4),
    num("bus", "Coste del autobús por persona (€)", bp, full ? 3 : 4),
    num("each", "Coste total por persona (€)", each, full ? 3 : 5, { from: "bus", op: "add", operand: P.toJSON() }),
    ...(full ? [
      num("total", "Coste total de la excursión (€)", total, 2),
      { id: "frac", label: "¿Qué fracción del total es el autobús? (fracción irreducible)", interaction: "fraction" as const, points: 3, spec: numSpec(frac, "reducedFraction") },
    ] : []),
    num("verify", `Comprobación: ${s} · coste por persona = ? (€)`, total, full ? 2 : 5),
    ...(full ? [{ id: "sense", label: "¿Tiene sentido el resultado?", interaction: "choice" as const, points: 2, choices: sense.choices, spec: sense.spec }] : []),
  ];
  const lines: [string, string][] = [
    [`Las ${h} horas no hacen falta`, "es el dato que no necesito"],
    [`${s} · ${t(P)} = ${t(act)} €`, "actividad para todo el grupo"],
    [`${t(B)} : ${s} = ${t(bp)} €`, `el autobús se reparte entre los ${s} alumnos, no entre el precio`],
    [`${t(P)} + ${t(bp)} = ${t(each)} €`, "actividad + autobús por persona"],
    ...(full ? [[`${t(act)} + ${t(B)} = ${t(total)} €`, "coste total de la excursión"] as [string, string], [`${t(B)} : ${t(total)} = ${fr}`, "fracción del total que es el autobús, simplificada"] as [string, string]] : []),
  ];
  return {
    prompt: `${s} alumnos van de excursión. La actividad cuesta ${t(P)} € por persona y el autobús cuesta ${t(B)} € en total. La visita dura ${h} horas.${full ? " Comprueba tus resultados y explica si tienen sentido." : ""}`,
    interaction: "steps" as const, parts,
    hints: ["Decide primero qué datos necesitas.", `El autobús se reparte entre los ${s} alumnos: divide entre ${s}, no entre el precio.`],
    workedSolution: [
      ...pasos(lines, full ? `${t(each)} € por persona, ${t(total)} € en total; el autobús es ${fr} del total` : `${t(each)} € por persona`),
      `Comprobación: ${s} · ${t(each)} = ${t(total)} = ${t(act)} + ${t(B)}${full ? ". Tiene sentido: coincide." : ""}`,
    ],
    errorSignatures: [
      ...sigs(bp, [["READ_WRONG_DATA", B.div(P)], ["READ_WRONG_DATA", B.mul(q(s))]], "bus"),
      ...sigs(each, [["COM_MISSING_STEP", P], ["COM_MISSING_STEP", bp], ["READ_WRONG_DATA", P.add(B)]], "each"),
      ...data.sigs.map((x) => ({ ...x, partId: "irrelevant" })),
      ...(full ? [
        ...sigs(total, [["COM_MISSING_STEP", B], ["COM_MISSING_STEP", act], ["READ_WRONG_DATA", each]], "total"),
        ...sigs(frac, [["READ_WRONG_DATA", B.div(act)], ["READ_WRONG_DATA", act.div(total)]], "frac"),
        ...sense.sigs.map((x) => ({ ...x, partId: "sense" })),
      ] : []),
    ],
    params: { ...p, check: { activity: `${s}*${c(P)}`, bus: `${c(B)}/${s}`, each: `${c(P)}+${c(B)}/${s}`, verify: `${s}*(${c(P)}+${c(B)}/${s})`, ...(full ? { total: `${s}*${c(P)}+${c(B)}`, frac: `${c(B)}/(${s}*${c(P)}+${c(B)})` } : {}) } },
    estimatedSeconds: full ? 420 : 360,
  };
}

/** §8.1 D: trip with activity price per person, shared bus, irrelevant duration, two-way check. Points in tenths of the 2,0 slot (2/4/4/5/5, pinned by the exam blueprint). */
defineFamily({
  id: "APP.trip", skillIds: ["APP.multistep", "APP.data", "APP.prices"], levels: [2, 3], variants: ["standard"],
  sample: sampleTrip, build: (p) => buildTrip(p, false),
});

/** Same trip with the school's full criterion D sequence: data, per person, total, fraction of the total, check and "does it make sense?". */
defineFamily({
  id: "APP.tripfull", skillIds: ["APP.multistep", "APP.data", "APP.prices"], levels: [2, 3], variants: ["standard"],
  sample: sampleTrip, build: (p) => buildTrip(p, true),
});
