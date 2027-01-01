import { requireStudentPage } from "@/server/page-auth";
import { pool, query } from "@/server/db";
import { challengesView, leaderboard } from "@/server/services/gamification";
import { BLUEPRINTS } from "@/engine/exams";
import { listPapers } from "@/server/services/papers";
import { levelsLine } from "@/ui/exams/levels";
import { StartSession } from "@/ui/shell/StartSession";

export const dynamic = "force-dynamic";
export const metadata = { title: "Retos" };

export default async function ChallengesPage() {
  const a = await requireStudentPage();
  const view = await challengesView(pool(), a.profileId, a.tz);
  const board = await leaderboard(pool(), a, { scope: "family" });
  const exams = await query<{ blueprint_id: string; attempt_index: number; rubric_json: { byCriterion: Record<string, { points: string; max: string }>; paperName?: string | null }; graded_at: Date; session_id: string }>(
    "SELECT blueprint_id, attempt_index, rubric_json, graded_at, session_id FROM exam_results WHERE profile_id = $1 ORDER BY graded_at DESC LIMIT 10", [a.profileId]);
  // A paper assigned to this student is taken from Today, not practised first: its fixed questions would leak through the review.
  const assigned = new Set((await query<{ paper_id: string }>("SELECT scope_json->>'paperId' paper_id FROM assignments WHERE profile_id = $1 AND state = 'open' AND scope_json ? 'paperId'", [a.profileId])).map((r) => r.paper_id));
  const blueprints = (await listPapers(pool(), a.familyId)).papers.filter((p) => !(p.custom && assigned.has(p.id)));
  return (
    <main className="page grid">
      <h1>Retos</h1>

      <section aria-labelledby="sprints" className="grid">
        <h2 id="sprints" style={{ margin: 0 }}>Sprints</h2>
        <p className="muted small" style={{ margin: 0 }}>Supera tu mejor marca. Un sprint se desbloquea cuando demuestras precisión en la práctica normal.</p>
        {view.challenges.map((ch) => (
          <div key={ch.id} className="card grid" style={{ gap: ".5rem" }}>
            <div className="spread"><strong>{ch.name}</strong>{!ch.unlocked && <span className="pill">Bloqueado</span>}</div>
            {ch.unlocked ? (
              <div className="row">
                {ch.bests.map((b) => (
                  <div key={b.duration} className="grid" style={{ gap: ".15rem", justifyItems: "start" }}>
                    <StartSession className="btn secondary sm" body={{ mode: "sprint", duration: b.duration, scope: { challengeId: ch.id } }} label={`${b.duration} s`} />
                    <span className="muted small">{b.score === null ? "Sin marca todavía" : `Mejor marca: ${b.score}`}</span>
                  </div>
                ))}
              </div>
            ) : <p className="muted small" style={{ margin: 0 }}>Practica estas habilidades con buena precisión en dos sesiones para desbloquearlo.</p>}
          </div>
        ))}
      </section>

      <section className="card grid" aria-labelledby="weekly">
        <h2 id="weekly" style={{ margin: 0 }}>Retos semanales</h2>
        {view.weekly.challenges.map((w) => (
          <div key={w.code} className="grid" style={{ gap: ".2rem" }}>
            <div className="spread small"><span>{w.label}</span><span>{w.progress}/{w.target}{w.done ? " ✓" : ""}</span></div>
            <div className="bar" role="progressbar" aria-label={w.label} aria-valuemin={0} aria-valuemax={w.target} aria-valuenow={w.progress}><span style={{ width: `${(w.progress / w.target) * 100}%` }} /></div>
          </div>
        ))}
      </section>

      <section className="card grid" aria-labelledby="exams">
        <h2 id="exams" style={{ margin: 0 }}>Simulacros</h2>
        <p className="muted small" style={{ margin: 0 }}>Simulacros con formato de examen, calificados con los criterios A–D. Sin pistas ni correcciones hasta que lo entregues.</p>
        {blueprints.map((b) => (
          <div key={b.id} className="spread"><span>{b.name} <span className="muted small">· {b.minutes} min{b.custom ? " · de tu tutor" : ""}</span></span>
            <StartSession className="btn secondary sm" body={{ mode: "exam", scope: { blueprintId: b.id } }} label="Empezar" /></div>
        ))}
        {exams.length > 0 && (
          <>
            <h3 style={{ marginBottom: 0 }}>Simulacros anteriores</h3>
            <ul>{exams.map((e) => (
              <li key={e.session_id}><a href={`/exams/${e.session_id}`}>{e.rubric_json.paperName ?? BLUEPRINTS.find((b) => b.id === e.blueprint_id)?.name ?? "Simulacro"} #{e.attempt_index}</a> — {levelsLine(e.rubric_json.byCriterion) || "—"}</li>
            ))}</ul>
          </>
        )}
      </section>

      <section className="card grid" aria-labelledby="family">
        <h2 id="family" style={{ margin: 0 }}>Clasificación del grupo</h2>
        {!board.visible ? (
          <p className="muted small" style={{ margin: 0 }}>{board.reason === "not_opted_in" ? "Activa compartir en tu perfil para ver la clasificación del grupo." : "La clasificación del grupo está desactivada. No pasa nada: lo que cuenta son tus mejores marcas."}</p>
        ) : (
          <table className="data"><caption className="sr-only">Esta semana, tablas de multiplicar 60 s</caption>
            <thead><tr><th>#</th><th>Nombre</th><th>Puntos</th></tr></thead>
            <tbody>{board.rows.map((r) => <tr key={r.alias}><td>{r.rank}</td><td>{r.alias}{r.me ? " (tú)" : ""}</td><td>{r.score}</td></tr>)}</tbody>
          </table>
        )}
      </section>
    </main>
  );
}
