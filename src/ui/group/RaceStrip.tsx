import Link from "next/link";
import type { RacesView } from "./RaceBoard";
import { leadLine, timeLeft } from "./race-text";

/** Today: a toque waiting for an answer, a race in progress, or a race that just ended. Links to Mi grupo. */
export function RaceStrip({ incoming, active, recent }: Pick<RacesView, "incoming" | "active" | "recent">) {
  const justEnded = recent.find((r) => r.result && r.fresh);
  if (!incoming.length && !active.length && !justEnded) return null;
  return (
    <section className="card grid toque-card" aria-labelledby="race-strip">
      <h2 id="race-strip" style={{ margin: 0, fontSize: "1.05rem" }}>Carreras</h2>
      {incoming.map((t) => (
        <div key={t.id} className="spread"><span><span className="toque-hand" aria-hidden="true">👋</span> <strong>{t.opponent.alias}</strong> te ha dado un toque</span>
          <Link className="btn sm" href="/group">Responder</Link></div>
      ))}
      {active.map((r) => (
        <div key={r.id} className="spread"><span>Contra <strong>{r.opponent.alias}</strong>: {r.myXp}–{r.theirXp} · quedan {timeLeft(r.endsAt)}<br />
          <span className="muted small">{leadLine(r.myXp, r.theirXp, r.opponent.alias)}</span></span>
          <Link className="btn secondary sm" href="/group">Ver</Link></div>
      ))}
      {!incoming.length && !active.length && justEnded && (
        <div className="spread"><span>{justEnded.result === "won" ? `¡Ganaste la carrera contra ${justEnded.opponent.alias}! +10 XP` : justEnded.result === "draw" ? `Empate con ${justEnded.opponent.alias}.${justEnded.myXp ? " +5 XP" : ""}` : `${justEnded.opponent.alias} ganó esta vez. ¿Revancha?`}</span>
          <Link className="btn secondary sm" href="/group">{justEnded.result === "lost" ? "Revancha" : "Mi grupo"}</Link></div>
      )}
    </section>
  );
}
