import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudentPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { review } from "@/server/services/sessions";
import { Prompt } from "@/ui/exercises/Prompt";
import { SolutionSteps } from "@/ui/exercises/Feedback";
import { showInput } from "@/ui/exercises/showInput";

export const dynamic = "force-dynamic";
export const metadata = { title: "Repaso" };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireStudentPage();
  const { id } = await params;
  const r = await review(pool(), id, a.profileId).catch(() => null);
  if (!r) notFound();
  const exam = r.mode === "exam";
  // An exam shows every question, answered or not; other sessions only what was reached.
  const done = exam ? r.items : r.items.filter((i) => i.input !== null || i.state !== "pending");
  const pts = (x: string) => { const [n, d] = x.split("/"); const v = d ? Number(n) / Number(d) : Number(n); return (Math.round(v * 100) / 100).toString().replace(".", ","); };
  return (
    <main className="page grid">
      <p className="small"><Link href="/today">← Hoy</Link></p>
      <h1>Repaso</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {exam && r.result ? `Simulacro: ${pts(r.result.raw)} de ${pts(r.result.max)} puntos · ` : ""}{done.filter((i) => i.correct).length} de {done.length} bien{exam ? `, ${done.filter((i) => i.input === null).length} sin responder` : ""}. Lee los pasos de las que fallaste: ahí está lo que aprendes.</p>
      {done.map((i, n) => (
        <article key={i.itemId} className="card grid" aria-labelledby={`q-${i.itemId}`}>
          <div className="spread"><h2 id={`q-${i.itemId}`} style={{ margin: 0, fontSize: "1.05rem" }}>Pregunta {n + 1}</h2>
            <span className={`pill ${i.correct ? "teal" : "coral"}`}>{i.correct ? "Bien" : i.input === null ? "Sin responder" : "Todavía no"}{i.points ? ` · ${pts(i.points.earned)}/${pts(i.points.max)} pts` : ""}</span></div>
          <Prompt ex={i.exercise} />
          <dl className="small" style={{ margin: 0 }}>
            <dt className="muted">Tu respuesta</dt>{showInput(i.exercise, i.input).map((x, k) => <dd key={k} style={{ margin: 0 }}>{x.label && <span className="muted">{x.label}: </span>}{x.value}</dd>)}
            {!i.correct && <><dt className="muted">Respuesta correcta</dt>{showInput(i.exercise, i.answer).map((x, k) => <dd key={k} style={{ margin: 0 }}>{x.label && <span className="muted">{x.label}: </span>}{x.value}</dd>)}</>}
          </dl>
          {!i.correct && <SolutionSteps steps={i.workedSolution} />}
        </article>
      ))}
    </main>
  );
}
