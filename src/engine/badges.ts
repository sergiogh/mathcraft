export type BadgeCode = "FRAC_10_2DAYS" | "CHECKED_5_PROBLEMS" | "RECOVERED_3" | "SPRINT_20_90" | "SPEEDUP_15" | "RACE_WIN" | "RACE_5";

export const BADGES: Record<BadgeCode, { name: string; description: string }> = {
  FRAC_10_2DAYS: { name: "Cazafracciones", description: "10 aciertos independientes en fracciones en al menos dos días" },
  CHECKED_5_PROBLEMS: { name: "Doble comprobación", description: "5 problemas resueltos con comprobación correcta" },
  RECOVERED_3: { name: "Remontada", description: "3 conceptos recuperados tras un error" },
  SPRINT_20_90: { name: "Sprint constante", description: "20 aciertos en un sprint con al menos un 90 % de precisión" },
  SPEEDUP_15: { name: "Rapidez con seguridad", description: "mediana un 15 % más rápida en una habilidad, manteniendo ≥ 90 % de precisión" },
  RACE_WIN: { name: "Rayo", description: "ganar una carrera de puntos contra alguien de tu grupo" },
  RACE_5: { name: "Piloto", description: "terminar 5 carreras de puntos, ganes o no" },
};

export type BadgeInput = {
  fractionCorrectByDate: Record<string, number>;
  checkedProblems: number;
  recoveredConcepts: number;
  sprints: { correct: number; wrong: number }[];
  /** Per family: median seconds before/after with sample sizes (≥ 10 each) and accuracy after. */
  speedups: { before: number; after: number; nBefore: number; nAfter: number; accAfter: number }[];
};

/** Deterministic criteria. Each badge unlocks once (unique per profile in the database). */
export function evaluateBadges(i: BadgeInput): BadgeCode[] {
  const out: BadgeCode[] = [];
  const fracTotal = Object.values(i.fractionCorrectByDate).reduce((a, b) => a + b, 0);
  if (fracTotal >= 10 && Object.values(i.fractionCorrectByDate).filter((n) => n > 0).length >= 2) out.push("FRAC_10_2DAYS");
  if (i.checkedProblems >= 5) out.push("CHECKED_5_PROBLEMS");
  if (i.recoveredConcepts >= 3) out.push("RECOVERED_3");
  if (i.sprints.some((s) => s.correct >= 20 && s.correct / (s.correct + s.wrong) >= 0.9)) out.push("SPRINT_20_90");
  if (i.speedups.some((s) => s.nBefore >= 10 && s.nAfter >= 10 && s.accAfter >= 0.9 && s.after <= 0.85 * s.before)) out.push("SPEEDUP_15");
  return out;
}
