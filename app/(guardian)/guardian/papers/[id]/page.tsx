import Link from "next/link";
import { notFound } from "next/navigation";
import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { NotFound } from "@/server/http";
import { previewPaper } from "@/server/services/papers";
import { toPublic } from "@/engine/registry";
import { canonicalInput } from "@/engine/grading";
import { formatQ } from "@/math/format";
import { Prompt } from "@/ui/exercises/Prompt";
import { SolutionSteps } from "@/ui/exercises/Feedback";
import { showInput } from "@/ui/exercises/showInput";
import { PracticePaper } from "@/ui/guardian/Practice";
import { paperHref } from "@/ui/guardian/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vista previa del examen" };

export default async function PaperPreview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sample?: string }> }) {
  const a = await requireGuardianPage();
  const id = decodeURIComponent((await params).id);
  const sample = Math.max(1, Math.min(999, Number((await searchParams).sample) || 1));
  const r = await previewPaper(pool(), a.familyId, id, sample).catch((e) => { if (e instanceof NotFound) return null; throw e; });
  if (!r) notFound();
  const { paper, items } = r;
  return (
    <main className="page grid">
      <p className="small"><Link href="/guardian/papers">← Exámenes</Link></p>
      <h1>{paper.name}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{paper.questions} {paper.questions === 1 ? "pregunta" : "preguntas"} · {paper.minutes} min · puntuado sobre 10. Esta es la muestra {sample}: las preguntas del banco cambian los números cada vez.</p>
      <div className="row">
        <Link className="btn secondary sm" href={`${paperHref(paper.id)}?sample=${sample + 1}`}>Otra muestra</Link>
        <PracticePaper paperId={paper.id} label="Hazlo tú" />
        <Link className="btn secondary sm" href={`/guardian/assignments?paper=${encodeURIComponent(paper.id)}`}>Asignar</Link>
        {paper.custom && <Link className="btn ghost sm" href={`${paperHref(paper.id)}/edit`}>Editar</Link>}
      </div>
      {items.length === 0 && <p className="error" role="alert">Este examen usa una pregunta que se ha eliminado. Edítalo para arreglarlo.</p>}
      {items.map(({ slot, ex }, n) => {
        const pub = toPublic(ex);
        return (
          <article key={slot.id} className="card grid" aria-labelledby={`q-${slot.id}`}>
            <div className="spread"><h2 id={`q-${slot.id}`} style={{ margin: 0, fontSize: "1.05rem" }}>Pregunta {n + 1}</h2>
              <span className="pill">Criterio {slot.criterion} · {formatQ(slot.points, "auto")} pts{slot.question ? " · tu pregunta" : ""}</span></div>
            <Prompt ex={pub} />
            <dl className="small" style={{ margin: 0 }}>
              <dt className="muted">Respuesta</dt>
              {showInput(pub, canonicalInput(ex.answer)).map((x, k) => <dd key={k} style={{ margin: 0 }}>{x.label && <span className="muted">{x.label}: </span>}{x.value}</dd>)}
            </dl>
            <SolutionSteps steps={ex.workedSolution} />
          </article>
        );
      })}
    </main>
  );
}
