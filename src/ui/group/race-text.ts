export function timeLeft(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((Date.parse(iso) - now) / 60_000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** One line that makes the gap concrete, without shaming the one behind. */
export function leadLine(my: number, their: number, alias: string): string {
  if (my === their) return my === 0 ? "Aún no ha sumado nadie. ¡Sal tú primero!" : "¡Empate! El siguiente acierto decide.";
  const gap = Math.abs(my - their);
  return my > their ? `Vas ganando por ${gap} XP. ¡Que no te alcance!` : `${alias} te saca ${gap} XP. Una misión y le alcanzas.`;
}

/** What a finished race paid: a draw where nobody practised pays nothing. */
export function resultLabel(result: "won" | "lost" | "draw", myXp: number | null): string {
  if (result === "won") return "¡Ganaste! +10 XP";
  if (result === "lost") return "Esta vez no";
  return myXp ? "Empate · +5 XP" : "Empate";
}
