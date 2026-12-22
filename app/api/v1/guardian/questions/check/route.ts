import { z } from "zod";
import { api, BadRequest } from "@/server/http";
import { requireGuardian } from "@/server/access";
import { CustomQuestionError, parseCustomQuestion } from "@/engine/custom";
import { grade } from "@/engine/grading";
import type { NumberSpec } from "@/engine/types";

const FORMS: Record<string, string> = { integer: "un número entero", decimal: "un decimal", reducedFraction: "una fracción irreducible" };

/** Grade a test input against a number answer with the real grader, before the question is saved. */
export const POST = api(async (req, ctx) => {
  await requireGuardian(req);
  const b = await ctx.body(z.object({ value: z.string().max(32), require: z.enum(["any", "integer", "decimal", "reducedFraction"]), text: z.string().max(32) }));
  let spec: NumberSpec;
  try {
    const q = parseCustomQuestion({ skillId: "NAT.mental", level: 1, prompt: "check", answer: { kind: "number", value: b.value, require: b.require }, workedSolution: [] });
    if (q.answer.kind !== "number") throw new BadRequest();
    spec = { kind: "number", value: q.answer.value, require: q.answer.require };
  } catch (e) {
    if (e instanceof CustomQuestionError) throw new BadRequest(e.message, "invalid_question");
    throw e;
  }
  const g = grade(spec, { text: b.text }, []);
  const message = g.correct ? "Aceptada." : g.invalid ? "Esta entrada no se puede leer como número." : !g.formOk ? `El valor es correcto, pero la respuesta debe ser ${FORMS[b.require] ?? "de la forma pedida"}.` : "No aceptada: es otro valor.";
  return { correct: g.correct, message };
});
