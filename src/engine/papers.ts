import { z } from "zod";
import { Q } from "@/math/rational";
import { rng } from "./prng";
import { familiesForSkill } from "./registry";
import { CUSTOM_FAMILY } from "./custom";
import type { Criterion } from "./exams";
import type { Difficulty } from "./types";

export const MAX_PAPER_QUESTIONS = 30;
export const MAX_BLOCK_COUNT = 10;

const criterion = z.enum(["A", "B", "C", "D"]);
const points = z.string().regex(/^\d{1,2}([.,]\d{1,2})?$/, "Puntos como 1 o 1,5.").refine((p) => !Q.parseDecimal(p.replace(",", ".")).isZero(), "Los puntos deben ser mayores que cero.");

export const PaperSlotInput = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("bank"),
    skillId: z.string().max(40).refine((id) => familiesForSkill(id).length > 0, "No hay banco de preguntas para esta habilidad."),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    count: z.number().int().min(1).max(MAX_BLOCK_COUNT),
    criterion, points,
  }),
  z.strictObject({ kind: z.literal("question"), questionId: z.guid(), criterion, points }),
]);
export type PaperSlot = z.infer<typeof PaperSlotInput>;

export const PaperSlots = z.array(PaperSlotInput).min(1, "Añade al menos una pregunta.").max(MAX_PAPER_QUESTIONS)
  .refine((xs) => questionCount(xs) <= MAX_PAPER_QUESTIONS, `Máximo ${MAX_PAPER_QUESTIONS} preguntas.`);

export const questionCount = (xs: PaperSlot[]) => xs.reduce((n, s) => n + (s.kind === "bank" ? s.count : 1), 0);

export function parsePaperSlots(raw: unknown): PaperSlot[] {
  return PaperSlots.parse(raw);
}

export type ExpandedSlot = { id: string; criterion: Criterion; points: Q; seed: string; level: Difficulty } & (
  | { kind: "bank"; familyId: string }
  | { kind: "question"; familyId: typeof CUSTOM_FAMILY; questionId: string }
);

const TEN = Q.of(10);

/** One slot per question; bank blocks draw a family of their skill per question. Points rescaled to exactly 10. */
export function expandPaper(slots: PaperSlot[], seed: string): ExpandedSlot[] {
  const out: ExpandedSlot[] = [];
  slots.forEach((s, bi) => {
    const p = Q.parseDecimal(s.points.replace(",", "."));
    if (s.kind === "question") {
      out.push({ id: `q${bi + 1}`, kind: "question", familyId: CUSTOM_FAMILY, questionId: s.questionId, criterion: s.criterion, points: p, level: 2, seed: `${seed}:q${bi + 1}` });
      return;
    }
    const fams = familiesForSkill(s.skillId);
    for (let k = 0; k < s.count; k++) {
      const id = `b${bi + 1}_${k + 1}`;
      const fam = rng(`${seed}:${id}`).pick(fams);
      out.push({ id, kind: "bank", familyId: fam.id, criterion: s.criterion, points: p, level: s.level, seed: `${seed}:${id}` });
    }
  });
  const total = out.reduce((a, x) => a.add(x.points), Q.ZERO);
  const factor = TEN.div(total);
  return out.map((x) => ({ ...x, points: x.points.mul(factor) }));
}
