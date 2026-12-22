import type { GradeResult } from "./grading";
import type { ErrorTag } from "./types";
import { LESSONS, type Lesson } from "./lessons";

export { LESSONS, type Lesson };

/** Words that must never appear in feedback (no condescension, no alarms). */
export const BANNED_WORDS = ["¡mal!", "fácil", "obviamente", "simplemente", "tonto", "descuido", "has fallado", "suspendido"];

export type Diagnosis = { tags: ErrorTag[]; confident: boolean };

/** Turn matched signatures into a diagnosis. Several hypotheses are recorded, none asserted. */
export function diagnose(g: GradeResult): Diagnosis {
  if (g.correct || g.invalid || !g.formOk) return { tags: [], confident: true };
  const tags = [...new Set(g.matchedTags)];
  if (tags.length === 0) return { tags: ["UNKNOWN"], confident: false };
  return { tags, confident: tags.length === 1 };
}

export type Feedback = { praise?: string; issue?: string; rule?: string; ojo?: string; lessonTag?: ErrorTag; steps: string[] };

const FORM_MESSAGES: Record<string, string> = {
  reduce: "¡Valor correcto! Ahora simplifícala hasta una fracción irreducible.",
  format_decimal: "¡Valor correcto! Esta pregunta pide un número decimal.",
  format_integer: "¡Valor correcto! Escríbelo como número entero.",
  format_fraction: "¡Valor correcto! Esta pregunta pide una fracción.",
  powers: "¡Valor correcto! Escríbelo con potencias: 2² en lugar de 2 · 2.",
};

const INVALID_MESSAGES: Record<string, string> = {
  thousands_separator: "Escribe los números enteros sin separador de millares (2500) y usa coma para los decimales (2,5).",
  format_integer: "¡Valor correcto! Escríbelo como número entero y vuelve a comprobar.",
};

/** Feedback rule: acknowledge what is right first, point to one concrete issue, give the rule. */
export function feedbackFor(g: GradeResult, d: Diagnosis): Feedback {
  if (g.correct) return { praise: "¡Correcto!", steps: [] };
  if (g.invalid) return { issue: (g.message && INVALID_MESSAGES[g.message]) ?? "No hemos podido leer tu respuesta. Revisa el formato e inténtalo de nuevo.", steps: [] };
  if (!g.formOk && g.message && FORM_MESSAGES[g.message]) return { praise: FORM_MESSAGES[g.message], steps: [], lessonTag: g.message === "reduce" ? "CON_FRAC_NOT_REDUCED" : undefined };

  let praise: string | undefined;
  if (g.parts) {
    const ps = Object.values(g.parts);
    const ok = ps.filter((p) => p.correct).length;
    if (ok > 0) praise = `${ok} de ${ps.length} pasos están bien.`;
    const consistent = ps.filter((p) => !p.correct && p.consistent).length;
    if (consistent) praise = `${praise ? praise + " " : ""}Tus pasos siguientes son coherentes con tu resultado anterior.`;
  }
  if (g.message === "remainder_too_big") return { praise, issue: LESSONS.CON_REMAINDER.issue, rule: LESSONS.CON_REMAINDER.rule, ojo: LESSONS.CON_REMAINDER.ojo, lessonTag: "CON_REMAINDER", steps: LESSONS.CON_REMAINDER.steps };

  const primary = (d.confident && d.tags[0]) || "UNKNOWN";
  const lesson = LESSONS[primary];
  return { praise, issue: lesson.issue, rule: lesson.rule, ojo: primary === "UNKNOWN" ? undefined : lesson.ojo, lessonTag: primary, steps: lesson.steps };
}
