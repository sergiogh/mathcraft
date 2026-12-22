import Link from "next/link";
import { requireGuardianOfPage } from "@/server/page-auth";
import { pool, query } from "@/server/db";
import { listNotes, report } from "@/server/services/guardian";
import { familiesForSkill, getFamily } from "@/engine/registry";
import { SKILLS, SKILL_BY_ID } from "@/curriculum/skills";
import { BLUEPRINTS } from "@/engine/exams";
import { UNITS } from "@/curriculum/units";
import { LESSONS } from "@/engine/lessons";
import { AddNote } from "@/ui/guardian/Notes";
import { FocusForm } from "@/ui/guardian/Focus";
import { getFocus } from "@/server/services/focus";
import { levelsOf } from "@/ui/exams/levels";
import type { ErrorTag } from "@/engine/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Informe" };

const pct = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${Math.round(x * 100)} %`);
const mins = (ms: number) => `${Math.round(ms / 60_000)} min`;
const famName = (f: string) => SKILL_BY_ID.get(getFamily(f)?.skillIds[0] ?? "")?.name ?? f;
const MODE: Record<string, string> = { mission: "Misión", practice: "Práctica", diagnostic: "Diagnóstico", retry: "Laboratorio de errores", review: "Repaso", sprint: "Sprint", exam: "Examen" }
const STATUS: Record<string, string> = { new: "nueva", calibrating: "calibrando", learning: "aprendiendo", mastered: "dominada", review_due: "repaso pendiente", remediation: "en refuerzo" };;

function show(x: unknown): string {
  if (x === null || x === undefined) return "—";
  const v = x as { text?: string; ids?: string[]; quotient?: string; remainder?: string; parts?: Record<string, unknown> };
  if (v.text !== undefined) return v.text || "(vacío)";
  if (v.ids) return v.ids.join(", ") || "(ninguno)";
  if (v.quotient !== undefined) return `c ${v.quotient}, r ${v.remainder}`;
  if (v.parts) return Object.entries(v.parts).map(([k, p]) => `${k}: ${show(p)}`).join("; ");
  return JSON.stringify(x);
}

export default async function ProfileReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await requireGuardianOfPage(id);
  const [p] = await query<{ alias: string }>("SELECT alias FROM profiles WHERE id = $1", [id]);
  const r = await report(pool(), a, id);
  const { notes } = await listNotes(pool(), id);
  const focus = await getFocus(pool(), id);
  const focusUnits = UNITS.map((u) => ({ id: u.id, name: u.name, skills: SKILLS.filter((s) => s.unit === u.id && familiesForSkill(s.id).length > 0).map((s) => ({ id: s.id, name: s.name })) })).filter((u) => u.skills.length);
  return (
    <main className="page grid">
      <p className="small"><Link href="/guardian">← Familia</Link></p>
      <div className="spread"><h1 style={{ margin: 0 }}>{p!.alias}</h1>
        <div className="row"><Link className="btn secondary sm" href={`/guardian/settings?profile=${id}`}>Ajustes y datos</Link><Link className="btn secondary sm" href={`/guardian/assignments?profile=${id}`}>Asignar práctica</Link></div></div>

      <section className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }} aria-label="Resumen">
        <div className="card index-card"><span className="muted small">Índice de dominio</span><span className="big">{r.globalIndex ?? "Calibrando"}</span><span className="muted small">cobertura {Math.round(r.coverage * 100)}%</span></div>
        <div className="card index-card"><span className="muted small">Aciertos sin ayuda</span><span className="big">{pct(r.d7.accuracy)}</span><span className="muted small">7 días · 30 días {pct(r.d30.accuracy)}</span></div>
        <div className="card index-card"><span className="muted small">Respuestas (30 días)</span><span className="big">{r.counts.independent + r.counts.assisted}</span><span className="muted small">{r.counts.independent} sin ayuda · {r.counts.assisted} con ayuda</span></div>
        <div className="card index-card"><span className="muted small">Tiempo activo</span><span className="big">{mins(r.activeTime.d7Ms)}</span><span className="muted small">7 días · 30 días {mins(r.activeTime.d30Ms)}</span></div>
        <div className="card index-card"><span className="muted small">Racha</span><span className="big">{r.streak.current}</span><span className="muted small">mejor {r.streak.best} · nivel {r.level}</span></div>
      </section>

      {r.alerts.length > 0 && (
        <section className="card grid" aria-labelledby="al"><h2 id="al" style={{ margin: 0 }}>Requiere atención</h2>
          {r.alerts.map((al, i) => <div key={i} className="alert small">{al.detail}</div>)}</section>
      )}

      <section className="card grid" aria-labelledby="rf">
        <details open={focus.skills.length === 0 ? undefined : true}>
          <summary><h2 id="rf" style={{ margin: 0, display: "inline" }}>Refuerzo{focus.skills.length ? ` (${focus.skills.length})` : ""}</h2></summary>
          {focus.skills.length > 0 && <p className="small">{focus.skills.map((f) => f.name + (f.superada ? " (superada)" : "")).join(" · ")}</p>}
          <FocusForm profileId={id} units={focusUnits} selected={focus.skills.map((f) => f.skillId)} superadas={focus.skills.filter((f) => f.superada).map((f) => f.skillId)} />
        </details>
      </section>

      <section className="card grid" aria-labelledby="sk">
        <h2 id="sk" style={{ margin: 0 }}>Habilidades</h2>
        <table className="data"><caption className="sr-only">Dominio por habilidad</caption>
          <thead><tr><th scope="col">Habilidad</th><th scope="col">Nivel</th><th scope="col">Dominio</th><th scope="col">Estado</th></tr></thead>
          <tbody>{UNITS.flatMap((u) => r.mastery.filter((m) => m.unit === u.id)).map((m) => (
            <tr key={m.skillId}><th scope="row">{m.name}</th><td>{m.level}</td><td>{m.calibrating ? "calibrando" : m.score}</td><td>{STATUS[m.status] ?? m.status}</td></tr>
          ))}</tbody>
        </table>
      </section>

      {(Object.keys(r.conceptualFamilies).length > 0 || r.concepts.recovered.length > 0) && (
        <section className="card grid" aria-labelledby="mis"><h2 id="mis" style={{ margin: 0 }}>Errores de concepto (30 días)</h2>
          <ul style={{ margin: 0 }}>{Object.entries(r.conceptualFamilies).sort((x, y) => y[1] - x[1]).map(([f, n]) => <li key={f}>{famName(f)}: {n}</li>)}</ul>
          {r.concepts.recovered.length > 0 && <p className="small muted" style={{ margin: 0 }}>Recuperadas tras una corrección: {r.concepts.recovered.length} {r.concepts.recovered.length > 1 ? "habilidades" : "habilidad"}.</p>}
        </section>
      )}

      {r.diagnosticComparison.length > 0 && (
        <section className="card grid" aria-labelledby="dg"><h2 id="dg" style={{ margin: 0 }}>Diagnóstico y ahora</h2>
          <table className="data"><thead><tr><th scope="col">Habilidad</th><th scope="col">Diagnóstico</th><th scope="col">Últimas 10</th></tr></thead>
            <tbody>{r.diagnosticComparison.map((d) => <tr key={d.skillId}><th scope="row">{d.name}</th><td>{pct(d.diagnostic)}</td><td>{d.recentN ? `${pct(d.recent)} (${d.recentN})` : "—"}</td></tr>)}</tbody></table>
        </section>
      )}

      {r.exams.length > 0 && (
        <section className="card grid" aria-labelledby="ex"><h2 id="ex" style={{ margin: 0 }}>Exámenes</h2>
          <table className="data"><thead><tr><th scope="col">Examen</th>{["A", "B", "C", "D"].map((k) => <th key={k} scope="col">Nivel {k}</th>)}</tr></thead>
            <tbody>{r.exams.map((e, i) => (
              <tr key={i}><th scope="row">{e.paperName ?? BLUEPRINTS.find((b) => b.id === e.blueprintId)?.name ?? "Examen"} #{e.attemptIndex}</th>
                {levelsOf(e.byCriterion).map((c) => <td key={c.k} title={c.band ?? undefined}>{c.level ?? "—"}</td>)}</tr>
            ))}</tbody></table>
        </section>
      )}

      {r.speed.length > 0 && (
        <section className="card grid" aria-labelledby="sp"><h2 id="sp" style={{ margin: 0 }}>Velocidad</h2>
          <table className="data"><thead><tr><th scope="col">Tipo de ejercicio</th><th scope="col">Mediana</th><th scope="col">Tendencia</th></tr></thead>
            <tbody>{r.speed.slice(0, 12).map((f) => <tr key={`${f.familyId}-${f.level}`}><th scope="row">{famName(f.familyId)} · L{f.level}</th><td>{f.median}s</td><td>{f.trend === null ? "—" : f.trend < 0 ? `${Math.round(-f.trend * 100)}% más rápido` : `${Math.round(f.trend * 100)}% más lento`}</td></tr>)}</tbody></table>
        </section>
      )}

      <section className="card grid" aria-labelledby="it">
        <h2 id="it" style={{ margin: 0 }}>Respuestas recientes</h2>
        {r.items.length === 0 && <p className="muted" style={{ margin: 0 }}>Todavía no hay respuestas.</p>}
        {r.items.map((i, n) => (
          <details key={n} className="item-row">
            <summary><span className={`pill ${i.correct ? "teal" : "coral"}`}>{i.correct ? "Correcta" : "Incorrecta"}</span> {i.prompt.slice(0, 80)}{i.prompt.length > 80 ? "…" : ""}
              <span className="muted small"> · {MODE[i.mode] ?? i.mode} · {new Date(i.at).toLocaleDateString("es-ES")}{i.independent || i.mode === "sprint" ? "" : " · con ayuda"}</span></summary>
            <dl className="small">
              <dt className="muted">Respuesta dada</dt><dd>{show(i.input)}</dd>
              <dt className="muted">Respuesta correcta</dt><dd>{show(i.answer)}</dd>
              {i.firstWrongStep && <><dt className="muted">Primer paso incorrecto</dt><dd>{i.firstWrongStep}</dd></>}
              {i.tags.length > 0 && <><dt className="muted">Tipo de error</dt><dd>{i.tags.map((t) => LESSONS[t as ErrorTag]?.title ?? t).join(", ")}</dd></>}
              {i.hints > 0 && <><dt className="muted">Pistas usadas</dt><dd>{i.hints}</dd></>}
              <dt className="muted">Solución paso a paso</dt><dd><ol>{i.solution.map((s, k) => <li key={k}>{s}</li>)}</ol></dd>
            </dl>
          </details>
        ))}
      </section>

      <section className="card grid" aria-labelledby="nt">
        <h2 id="nt" style={{ margin: 0 }}>Notas</h2>
        <AddNote profileId={id} />
        {notes.map((n) => <p key={n.id} className="small" style={{ margin: 0 }}><span className="muted">{new Date(n.createdAt).toLocaleDateString("es-ES")}: </span>{n.text}</p>)}
      </section>
    </main>
  );
}
