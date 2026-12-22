import { createHash } from "node:crypto";
import { z } from "zod";
import { rng } from "./prng";
import { fingerprint } from "./registry";
import { SKILL_BY_ID, CATALOG_VERSION } from "@/curriculum/skills";
import { parseNumberInput } from "@/math/parse";
import type { RationalJSON } from "@/math/rational";
import type { Choice, Difficulty, ExercisePrivate, NumberRequire } from "./types";

/** Family id of every guardian-written question. Never a registry family. */
export const CUSTOM_FAMILY = "CUSTOM";
export const PROMPT_MAX = 600;

const FORMAT: Record<NumberRequire, string | undefined> = { any: undefined, integer: "número entero", decimal: "número decimal", reducedFraction: "fracción irreducible" };

const text = (max: number) => z.string().trim().min(1).max(max);
export const CustomQuestionInput = z.strictObject({
  skillId: z.string().max(40).refine((id) => SKILL_BY_ID.has(id), "Habilidad desconocida."),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  prompt: text(PROMPT_MAX),
  answer: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("number"), value: z.string().max(32), require: z.enum(["any", "integer", "decimal", "reducedFraction"]) }),
    z.strictObject({ kind: z.literal("choice"), choices: z.array(z.strictObject({ text: text(80), correct: z.boolean() })).min(2).max(6) }),
  ]),
  workedSolution: z.array(text(200)).max(8),
});
export type CustomQuestionInput = z.infer<typeof CustomQuestionInput>;

export type CustomAnswer =
  | { kind: "number"; value: RationalJSON; display: string; require: NumberRequire }
  | { kind: "choice"; choices: { text: string; correct: boolean }[] };
export type CustomQuestion = { skillId: string; level: 1 | 2 | 3; prompt: string; answer: CustomAnswer; workedSolution: string[] };

export class CustomQuestionError extends Error {}

/** Validate a guardian's question and normalise the answer to an exact value. Throws on anything invalid. */
export function parseCustomQuestion(raw: unknown): CustomQuestion {
  const b = CustomQuestionInput.parse(raw);
  if (b.answer.kind === "choice") {
    const cs = b.answer.choices;
    if (cs.filter((c) => c.correct).length !== 1) throw new CustomQuestionError("Marca exactamente una opción correcta.");
    if (new Set(cs.map((c) => c.text.toLowerCase())).size !== cs.length) throw new CustomQuestionError("Las opciones deben ser distintas.");
    return { ...b, answer: { kind: "choice", choices: cs } };
  }
  const p = parseNumberInput(b.answer.value);
  if (!p.ok) throw new CustomQuestionError("No se puede leer la respuesta como número. Usa 2,5 o 3/4.");
  const v = p.value;
  const req = b.answer.require;
  if (req === "integer" && v.d !== 1n) throw new CustomQuestionError("Una respuesta entera no puede tener decimales.");
  if (req === "decimal" && !v.isFiniteDecimal()) throw new CustomQuestionError("Este valor no tiene expresión decimal exacta.");
  if (req === "reducedFraction" && v.d === 1n) throw new CustomQuestionError("Un número entero no es una respuesta en forma de fracción.");
  return { ...b, answer: { kind: "number", value: v.toJSON(), display: b.answer.value.trim(), require: req } };
}

const h = (s: string, n: number) => createHash("sha256").update(s).digest("hex").slice(0, n);

/** Turn a stored guardian question into an exercise. Options are shuffled and get fresh ids per seed. */
export function customExercise(q: CustomQuestion & { id: string }, seed: string): ExercisePrivate {
  const templateKey = `custom:${q.id}`;
  let choices: Choice[] | undefined;
  let answer: ExercisePrivate["answer"];
  let interaction: ExercisePrivate["interaction"];
  let answerFormat: string | undefined;
  if (q.answer.kind === "choice") {
    const all = rng(`custom|${seed}|${q.id}`).shuffle(q.answer.choices);
    choices = all.map((c, i) => ({ id: `o${h(`${seed}|${q.id}|${i}`, 6)}`, text: c.text }));
    answer = { kind: "choice", choiceIds: [choices[all.findIndex((c) => c.correct)]!.id], exactSet: false };
    interaction = "choice";
  } else {
    answer = { kind: "number", value: q.answer.value, require: q.answer.require };
    interaction = q.answer.require === "reducedFraction" ? "fraction" : "number";
    answerFormat = FORMAT[q.answer.require];
  }
  return {
    instanceId: h(`inst|${seed}|${templateKey}`, 24),
    templateId: h(`tpl|${templateKey}`, 12),
    templateKey,
    familyId: CUSTOM_FAMILY,
    contentVersion: CATALOG_VERSION,
    skillIds: [q.skillId],
    difficulty: q.level as Difficulty,
    prompt: q.prompt,
    choices,
    interaction,
    answerFormat,
    hintCount: 0,
    estimatedSeconds: 90,
    timed: false,
    seed,
    params: { questionId: q.id },
    answer,
    workedSolution: q.workedSolution,
    hints: [],
    errorSignatures: [],
    fingerprint: fingerprint(templateKey, { seed }),
  };
}
