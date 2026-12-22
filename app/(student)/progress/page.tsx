import { requireStudentPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { history, progress } from "@/server/services/progress";
import { UNITS } from "@/curriculum/units";
import { addDays, localDate } from "@/engine/time";
import { shortDate } from "@/ui/shell/dates";
import { Evolution } from "@/ui/progress/Evolution";

export const dynamic = "force-dynamic";
export const metadata = { title: "Progreso" };

const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)} %`);
const MODE: Record<string, string> = { mission: "Misión", practice: "Práctica", diagnostic: "Diagnóstico", retry: "Laboratorio de errores", review: "Repaso", sprint: "Sprint", exam: "Simulacro" };
const CRIT: Record<string, string> = { A: "Conocimiento y comprensión", B: "Investigación de patrones", C: "Comunicación", D: "Aplicación en contextos de la vida real" };

export default async function ProgressPage() {
  const a = await requireStudentPage();
  const pr = await progress(pool(), a.profileId, a.tz);
  const h = await history(pool(), a.profileId);
  const today = localDate(new Date().toISOString(), a.tz);
  const dayMap = new Map(pr.calendar.map((d) => [d.localDate, d]));
  const cal = Array.from({ length: 35 }, (_, i) => addDays(today, i - 34));
  const series = h.sessions.filter((s) => s.state === "completed" && s.answered > 0 && s.mode !== "sprint").slice(0, 20).reverse()
    .map((s) => ({ label: shortDate(s.localDate), mode: MODE[s.mode] ?? s.mode, accuracy: s.correct / s.answered }));
  return (
    <main className="page grid">
      <h1>Progreso</h1>
      <section className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }} aria-label="Indicadores">
        <div className="card index-card"><span className="muted small">Índice de dominio</span><span className="big">{pr.globalIndex === null ? "Calibrando" : pr.globalIndex}</span>
          <span className="muted small">Cobertura: {Math.round(pr.coverage * 100)} % de las habilidades</span></div>
        <div className="card index-card"><span className="muted small">Precisión (7 días)</span><span className="big">{pct(pr.d7.accuracy)}</span><span className="muted small">{pr.d7.n} respuestas sin ayuda</span></div>
        <div className="card index-card"><span className="muted small">Precisión (30 días)</span><span className="big">{pct(pr.d30.accuracy)}</span><span className="muted small">{pr.d30.n} respuestas</span></div>
        <div className="card index-card"><span className="muted small">Racha</span><span className="big">{pr.streak.current}</span><span className="muted small">mejor {pr.streak.best} · constancia {Math.round(pr.streak.consistency30 * 100)} %</span></div>
      </section>

      <section className="card grid" aria-labelledby="units">
        <h2 id="units" style={{ margin: 0 }}>Islas</h2>
        {UNITS.map((u) => {
          const ms = pr.mastery.filter((m) => m.unit === u.id);
          if (!ms.length) return null;
          const known = ms.filter((m) => !m.calibrating);
          const sc = known.length ? Math.round(known.reduce((s, m) => s + m.score, 0) / known.length) : null;
          return (
            <div key={u.id} className="grid" style={{ gap: ".2rem" }}>
              <div className="spread small"><span><strong>{u.name}</strong> · {known.length}/{ms.length} habilidades calibradas</span><span>{sc === null ? "calibrando" : `${sc}/100`}</span></div>
              <div className="bar" role="progressbar" aria-label={`Dominio de ${u.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={sc ?? 0}><span style={{ width: `${sc ?? 0}%` }} /></div>
            </div>
          );
        })}
      </section>

      <section className="card grid" aria-labelledby="evo">
        <h2 id="evo" style={{ margin: 0 }}>Cómo vas</h2>
        {series.length < 2 ? <p className="muted">Termina un par de sesiones para ver tu evolución.</p> : <Evolution points={series} />}
      </section>

      <section className="card grid" aria-labelledby="cal">
        <h2 id="cal" style={{ margin: 0 }}>Últimas 5 semanas</h2>
        <div className="cal" role="list" aria-label="Calendario de actividad">
          {cal.map((d) => { const x = dayMap.get(d); const cls = x?.freezeUsed ? "freeze" : x?.completedMissions || x?.streakCredit ? "done" : x ? "study" : "";
            return <span key={d} role="listitem" className={cls} aria-label={`${d}: ${x?.freezeUsed ? "comodín de racha" : x?.completedMissions || x?.streakCredit ? "día de racha" : x ? "practicado" : "sin actividad"}`}>{Number(d.slice(8))}</span>; })}
        </div>
      </section>

      <section className="card grid" aria-labelledby="reviews">
        <h2 id="reviews" style={{ margin: 0 }}>Próximos repasos</h2>
        {pr.upcomingReviews.length === 0 ? <p className="muted" style={{ margin: 0 }}>Nada pendiente esta semana.</p> : (
          <ul style={{ margin: 0 }}>{pr.upcomingReviews.slice(0, 8).map((r) => <li key={r.skillId}>{r.name} — {r.dueAt! <= new Date().toISOString() ? "toca ahora" : shortDate(r.dueAt!)}</li>)}</ul>
        )}
      </section>

      {Object.values(pr.transfer).some((t) => t.max > 0) && (
        <section className="card grid" aria-labelledby="crit">
          <h2 id="crit" style={{ margin: 0 }}>Criterios de los simulacros (últimos 5)</h2>
          {Object.entries(pr.transfer).map(([k, t]) => (
            <div key={k} className="spread small"><span><strong>{k}</strong> {CRIT[k]}</span><span>{t.max ? `${Math.round((t.points / t.max) * 100)} %` : "—"}</span></div>
          ))}
        </section>
      )}

      <section className="card grid" aria-labelledby="records">
        <h2 id="records" style={{ margin: 0 }}>Marcas</h2>
        <p style={{ margin: 0 }}>Nivel {pr.level} · {pr.rank} · {pr.xp} XP</p>
        {pr.records.length === 0 ? <p className="muted" style={{ margin: 0 }}>Todavía no hay marcas de sprint.</p> : (
          <ul style={{ margin: 0 }}>{pr.records.map((r) => <li key={`${r.challengeId}-${r.duration}`}>{r.name} {r.duration} s — {r.score}</li>)}</ul>
        )}
      </section>
    </main>
  );
}
