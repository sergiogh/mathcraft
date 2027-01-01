import Link from "next/link";
import { requireStudentPage } from "@/server/page-auth";
import { pool, query } from "@/server/db";
import { progress } from "@/server/services/progress";
import { weeklyProgress } from "@/server/services/gamification";
import { UNITS } from "@/curriculum/units";
import { SKILL_BY_ID } from "@/curriculum/skills";
import { Mascot } from "@/ui/brand/Mascot";
import { Island } from "@/ui/brand/Island";
import { HUE } from "@/ui/progress/hues";
import { StartSession } from "@/ui/shell/StartSession";
import { shortDate } from "@/ui/shell/dates";
import { localDate } from "@/engine/time";
import { withTx } from "@/server/tx";
import { racesView } from "@/server/services/races";
import { RaceStrip } from "@/ui/group/RaceStrip";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hoy" };

export default async function TodayPage() {
  const a = await requireStudentPage();
  const [p] = await query<{ alias: string }>("SELECT alias FROM profiles WHERE id = $1", [a.profileId]);
  const [diag] = await query<{ n: string }>("SELECT count(*) n FROM sessions WHERE profile_id = $1 AND mode = 'diagnostic' AND state = 'completed'", [a.profileId]);
  const [open] = await query<{ id: string; mode: string; state: string }>(
    "SELECT id, mode, state FROM sessions WHERE profile_id = $1 AND state IN ('new','in_progress','paused') AND mode <> 'sprint' ORDER BY created_at DESC LIMIT 1", [a.profileId]);
  const assignments = await query<{ id: string; scope_json: { skillIds?: string[]; label?: string; paperId?: string; paperName?: string; minutes?: number; timed?: boolean }; due_date: string | null }>(
    "SELECT id, scope_json, due_date::text FROM assignments WHERE profile_id = $1 AND state = 'open' ORDER BY created_at DESC LIMIT 3", [a.profileId]);
  const [openExam] = await query<{ id: string; name: string | null; deadline_at: Date | null }>(
    "SELECT id, config_json->>'paperName' name, deadline_at FROM sessions WHERE profile_id = $1 AND mode = 'exam' AND state = 'in_progress' ORDER BY created_at DESC LIMIT 1", [a.profileId]);
  const MODE: Record<string, string> = { mission: "Misión", practice: "Práctica", diagnostic: "Diagnóstico", retry: "Laboratorio de errores", review: "Repaso", sprint: "Sprint", exam: "Simulacro" };
  const pr = await progress(pool(), a.profileId, a.tz);
  const weekly = await weeklyProgress(pool(), a.profileId, a.tz);
  const unitScore = (u: string) => {
    const ms = pr.mastery.filter((m) => m.unit === u && !m.calibrating);
    return ms.length ? Math.round(ms.reduce((s, m) => s + m.score, 0) / ms.length) : null;
  };
  const hour = Number(new Intl.DateTimeFormat("es-ES", { hour: "numeric", hourCycle: "h23", timeZone: a.tz }).format(new Date()));
  const hello = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  const today = pr.calendar.find((d) => d.localDate === localDate(new Date().toISOString(), a.tz));
  const best = pr.records.sort((x, y) => y.score - x.score)[0];
  const firstRun = Number(diag!.n) === 0;
  const races = await withTx((c) => racesView(c, a));

  return (
    <main className="page grid">
      <div className="row nowrap"><Mascot size={72} /><div><h1>{hello}, {p!.alias}!</h1>
        <p className="muted" style={{ margin: 0 }}>{today?.completedMissions ? "¡Misión de hoy completada! La práctica extra también cuenta." : "Tu misión de hoy está lista."}</p></div></div>

      {open && (
        <div className="card spread"><span><strong>Continúa donde lo dejaste</strong><br /><span className="muted small">{MODE[open.mode] ?? open.mode} · {open.state === "paused" ? "en pausa" : "en curso"}</span></span>
          <Link className="btn" href={open.mode === "exam" ? `/exams/${open.id}` : `/session/${open.id}`}>Reanudar</Link></div>
      )}

      {firstRun && (
        <div className="card grid">
          <h2 style={{ margin: 0 }}>Empieza con un diagnóstico rápido</h2>
          <p className="muted" style={{ margin: 0 }}>12 preguntas cortas para que MathQuest sepa por dónde empezar (más adelante habrá un segundo bloque de 12). Sin pistas y sin nota: solo un mapa de partida. Puedes saltártelo.</p>
          <div className="row"><StartSession className="btn teal" body={{ mode: "diagnostic" }} label="Empezar diagnóstico" /></div>
        </div>
      )}

      <section className="card grid" aria-labelledby="mission">
        <div className="spread"><h2 id="mission" style={{ margin: 0 }}>Misión diaria</h2><span className="pill teal">Racha de {pr.streak.current} {pr.streak.current === 1 ? "día" : "días"} · mejor {pr.streak.best}</span></div>
        <div className="row">
          <StartSession body={{ mode: "mission", missionMode: "normal" }} label="Empezar misión" />
          <StartSession className="btn secondary" body={{ mode: "mission", missionMode: "short" }} label="Corta (5 min)" />
          <StartSession className="btn secondary" body={{ mode: "mission", missionMode: "intensive" }} label="Intensiva" />
        </div>
        <p className="muted small" style={{ margin: 0 }}>{pr.nextGoal}{pr.streak.freezesAvailable ? ` · ${pr.streak.freezesAvailable} ${pr.streak.freezesAvailable === 1 ? "comodín de racha listo" : "comodines de racha listos"}` : ""}</p>
      </section>

      <RaceStrip incoming={races.incoming} active={races.active} recent={races.recent} />

      {openExam && (
        <section className="card spread" aria-labelledby="open-exam">
          <div><h2 id="open-exam" style={{ margin: 0, fontSize: "1.05rem" }}>Simulacro en curso</h2>
            <span className="muted small">{openExam.name ?? "Simulacro"}{openExam.deadline_at ? " · con tiempo" : ""}. Termínalo antes de empezar otro simulacro.</span></div>
          <Link className="btn sm" href={`/exams/${openExam.id}`}>Reanudar simulacro</Link>
        </section>
      )}

      {assignments.length > 0 && (
        <section className="card grid" aria-labelledby="assigned">
          <h2 id="assigned" style={{ margin: 0 }}>De tu tutor</h2>
          {assignments.map((x) => (
            <div key={x.id} className="spread"><span>{x.scope_json.label ?? x.scope_json.paperName ?? (x.scope_json.skillIds ?? []).map((s) => SKILL_BY_ID.get(s)?.name ?? s).join(", ")}
              {x.scope_json.paperId && <span className="muted small"> · simulacro{x.scope_json.timed ? ` · ${x.scope_json.minutes} min` : " · sin tiempo"}</span>}
              {x.due_date ? <span className="muted small"> · para el {shortDate(x.due_date)}</span> : null}</span>
              {x.scope_json.paperId
                ? <StartSession className="btn secondary sm" body={{ mode: "exam", scope: { blueprintId: x.scope_json.paperId }, timed: x.scope_json.timed }} label="Empezar simulacro" />
                : <StartSession className="btn secondary sm" body={{ mode: "practice", assignmentId: x.id }} label="Practicar" />}</div>
          ))}
        </section>
      )}

      <section aria-labelledby="map">
        <h2 id="map">Tu mapa</h2>
        <div className="islands">
          {UNITS.map((u) => { const sc = unitScore(u.id); return (
            <Link key={u.id} href={`/train/${u.id}`} className="island-link">
              <Island hue={HUE[u.id]!} mastery={sc} size={110} label={`${u.island}: ${sc === null ? "sin explorar" : `dominio ${sc}`}`} />
              <span>{u.island}</span>
            </Link>); })}
        </div>
      </section>

      <section className="card grid" aria-labelledby="week">
        <h2 id="week" style={{ margin: 0 }}>Esta semana</h2>
        {weekly.challenges.map((w) => (
          <div key={w.code} className="grid" style={{ gap: ".2rem" }}>
            <div className="spread small"><span>{w.label}</span><span>{w.progress}/{w.target}{w.done ? " ✓" : ""}</span></div>
            <div className="bar" role="progressbar" aria-label={w.label} aria-valuemin={0} aria-valuemax={w.target} aria-valuenow={w.progress}><span style={{ width: `${(w.progress / w.target) * 100}%` }} /></div>
          </div>
        ))}
        {best && <p className="muted small" style={{ margin: 0 }}>Mejor marca: {best.name} {best.duration} s — {best.score} puntos</p>}
      </section>
      <p className="muted small"><Link href="/install">Instalar en tu iPad</Link></p>
    </main>
  );
}
