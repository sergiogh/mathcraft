export type SprintRow = { alias: string; correct: number; wrong: number; finishedAt: string };

/** Higher net score first; ties: more correct, fewer wrong, earlier finish. */
export function rankSprint<T extends SprintRow>(rows: T[]): (T & { score: number; rank: number })[] {
  const scored = rows.map((r) => ({ ...r, score: Math.max(0, r.correct - r.wrong) }));
  scored.sort((a, b) => b.score - a.score || b.correct - a.correct || a.wrong - b.wrong || (a.finishedAt < b.finishedAt ? -1 : a.finishedAt > b.finishedAt ? 1 : 0));
  return scored.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** Same XP → same rank; display order by alias. */
export function rankXp(rows: { alias: string; xp: number }[]): { alias: string; xp: number; rank: number }[] {
  const sorted = [...rows].sort((a, b) => b.xp - a.xp || a.alias.localeCompare(b.alias));
  return sorted.map((r) => ({ ...r, rank: 1 + sorted.filter((o) => o.xp > r.xp).length }));
}

export const WEEKLY_CHALLENGES = [
  { code: "MISSIONS_4", target: 4, label: "Completa 4 misiones" },
  { code: "DECIMALS_10", target: 10, label: "10 aciertos independientes en decimales" },
  { code: "PROBLEMS_2", target: 2, label: "Resuelve 2 problemas completos" },
  { code: "SPRINT_1", target: 1, label: "1 sprint válido" },
] as const;
export type WeeklyChallengeCode = (typeof WEEKLY_CHALLENGES)[number]["code"];
