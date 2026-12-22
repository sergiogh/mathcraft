import Link from "next/link";
import { Mascot } from "@/ui/brand/Mascot";
import { LESSONS } from "@/engine/lessons";
import type { ErrorTag } from "@/engine/types";

export type SummaryData = {
  accuracyIndependent?: number | null; answered?: number; correctedConcepts?: ErrorTag[]; xp: number; badges?: { code: string; name: string; description: string }[];
  nextGoal?: string; streak?: { current: number; best: number }; countsForStreak?: boolean;
  correct?: number; wrong?: number; score?: number; accuracy?: number | null; validRecord?: boolean; newRecord?: boolean; previousBest?: number | null;
};

export function Summary({ data, mode }: { data: SummaryData; mode: string }) {
  const sprint = mode === "sprint";
  return (
    <main className="page grid summary">
      <div className="row"><Mascot size={88} mood="cheer" /><h1>{sprint ? "¡Sprint terminado!" : mode === "diagnostic" ? "Diagnóstico guardado" : "¡Misión completada!"}</h1></div>
      <div className="grid stats3">
        {sprint ? (<>
          <div className="card stat"><span className="big" data-testid="sprint-score">{data.score}</span><span className="muted">puntos ({data.correct} bien − {data.wrong} mal)</span></div>
          <div className="card stat"><span className="big">{data.accuracy === null || data.accuracy === undefined ? "—" : `${Math.round(data.accuracy * 100)} %`}</span><span className="muted">precisión</span></div>
          <div className="card stat"><span className="big">{data.newRecord ? "¡Nueva mejor marca!" : data.previousBest ?? "—"}</span><span className="muted">{data.newRecord ? "mejor marca personal" : data.validRecord ? "tu mejor marca" : "las marcas necesitan 5 o más respuestas y un 80 %"}</span></div>
        </>) : (<>
          <div className="card stat"><span className="big">{data.accuracyIndependent === null || data.accuracyIndependent === undefined ? "—" : `${Math.round(data.accuracyIndependent * 100)} %`}</span><span className="muted">sin ayuda</span></div>
          <div className="card stat"><span className="big">+{data.xp}</span><span className="muted">XP</span></div>
          <div className="card stat"><span className="big">{data.streak?.current ?? 0}</span><span className="muted">{(data.streak?.current ?? 0) === 1 ? "día de racha" : "días de racha"}{data.countsForStreak ? " ✓ hoy" : ""}</span></div>
        </>)}
      </div>
      {!!data.correctedConcepts?.length && (
        <section className="card"><h2>Corregido hoy</h2><ul>{data.correctedConcepts.map((t) => <li key={t}>{LESSONS[t]?.title ?? t}</li>)}</ul></section>
      )}
      {!!data.badges?.length && <section className="card"><h2>Nueva insignia</h2>{data.badges.map((b) => <p key={b.code}><strong>{b.name}</strong> — {b.description}</p>)}</section>}
      {data.nextGoal && <p className="card">{data.nextGoal}</p>}
      <div className="row">
        <Link className="btn" href="/challenges">Un reto más</Link>
        <Link className="btn secondary" href="/today">Volver a Hoy</Link>
      </div>
    </main>
  );
}
