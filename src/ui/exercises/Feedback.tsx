import type { Lesson } from "@/engine/lessons";
import { LessonVisualView } from "@/ui/lessons/visuals";

export type AttemptResult = {
  accepted: boolean; reason?: string; message?: string; correct?: boolean; formOk?: boolean; independent?: boolean; earnedXp?: number;
  feedback?: { praise?: string; issue?: string; rule?: string; ojo?: string }; solutionSteps?: string[]; lesson?: Lesson; offerEasier?: boolean; retryAvailable?: boolean;
  parts?: Record<string, { correct: boolean; points: number; max: number }>;
};

const Icon = ({ ok }: { ok: boolean }) => (
  <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill={ok ? "var(--teal-strong)" : "var(--coral-strong)"} />
    {ok ? <path d="M7 12.5 l3.2 3.2 L17 9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      : <path d="M12 6.5 v7 M12 16.8 v.4" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />}
  </svg>
);

/** Result of one answer. Rendered inside a reserved aria-live region so the layout never jumps. */
export function Feedback({ r, pending }: { r: AttemptResult | null; pending: boolean }) {
  if (pending) return <div className="fb pending"><strong>Pendiente de sincronizar</strong><p className="muted">Tu respuesta está guardada en este dispositivo y se comprobará cuando vuelvas a tener conexión.</p></div>;
  if (!r) return null;
  if (!r.accepted) return <div className="fb info"><p>{r.reason === "invalid" ? (r.message ?? "No hemos podido leer eso. Revisa el formato.") : r.reason === "expired" ? "Se acabó el tiempo." : "Esta pregunta ya estaba respondida."}</p></div>;
  const ok = Boolean(r.correct);
  return (
    <div className={`fb ${ok ? "ok" : "no"}`}>
      <div className="row nowrap"><Icon ok={ok} /><strong className="fb-title">{ok ? "¡Correcto!" : r.formOk === false && !r.feedback?.issue ? "Casi" : "Todavía no"}</strong>
        {r.earnedXp ? <span className="pill teal">+{r.earnedXp} XP</span> : null}
        {ok && r.independent === false && <span className="pill">respuesta de práctica</span>}</div>
      {r.feedback?.praise && !ok && <p>{r.feedback.praise}</p>}
      {r.feedback?.issue && <p>{r.feedback.issue}</p>}
      {r.feedback?.rule && <p className="rule"><strong>Regla:</strong> {r.feedback.rule}</p>}
      {r.feedback?.ojo && <p className="ojo">{r.feedback.ojo}</p>}
      {r.parts && <ul className="parts-result">{Object.entries(r.parts).map(([k, p]) => <li key={k} className={p.correct ? "ok" : "no"}>{k}: {p.correct ? "bien" : "revisa este paso"}</li>)}</ul>}
    </div>
  );
}

export function LessonPanel({ lesson }: { lesson: Lesson }) {
  return (
    <section className="lesson card" aria-labelledby="lesson-title">
      <h3 id="lesson-title">{lesson.title}</h3>
      <LessonVisualView kind={lesson.visual} />
      <p>{lesson.rule}</p>
      <ol className="steps">{lesson.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
    </section>
  );
}

export function SolutionSteps({ steps }: { steps: string[] }) {
  if (!steps.length) return null;
  return (
    <details className="solution" open>
      <summary>Solución paso a paso</summary>
      <ol className="steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
    </details>
  );
}
