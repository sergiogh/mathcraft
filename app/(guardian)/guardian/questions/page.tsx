import Link from "next/link";
import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { listQuestions } from "@/server/services/papers";
import { SKILL_BY_ID } from "@/curriculum/skills";
import { formatQ } from "@/math/format";
import { Q } from "@/math/rational";
import { QuestionForm, type QuestionInitial } from "@/ui/guardian/QuestionForm";
import { ArchiveButton } from "@/ui/guardian/Practice";
import { skillGroups, shortText } from "@/ui/guardian/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tus preguntas" };

export default async function QuestionsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const a = await requireGuardianPage();
  const { edit } = await searchParams;
  const { questions } = await listQuestions(pool(), a.familyId);
  const editing = questions.find((q) => q.id === edit);
  const answerText = (q: (typeof questions)[number]) =>
    q.answer.kind === "number" ? formatQ(Q.fromJSON(q.answer.value), "auto") : q.answer.choices.find((c) => c.correct)?.text ?? "";
  return (
    <main className="page grid">
      <p className="small"><Link href="/guardian/papers">← Exámenes</Link></p>
      <h1>Tus preguntas</h1>
      <p className="muted" style={{ marginTop: 0 }}>Escribe preguntas con una única respuesta correcta. Se corrigen automáticamente y puedes añadirlas a cualquier examen.</p>
      <QuestionForm key={editing?.id ?? "new"} groups={skillGroups()} initial={editing as QuestionInitial | undefined} />
      <section className="card" aria-labelledby="ql-h">
        <h2 id="ql-h" style={{ marginTop: 0 }}>Guardadas ({questions.length})</h2>
        {questions.length === 0 && <p className="muted">Todavía no hay ninguna.</p>}
        {questions.map((q) => (
          <div key={q.id} className="skill-row">
            <div><strong>{shortText(q.prompt, 90)}</strong>
              <div className="muted small">{SKILL_BY_ID.get(q.skillId)?.name ?? q.skillId} · nivel {q.level} · respuesta {answerText(q)}</div></div>
            <span className="row nowrap"><Link className="btn ghost sm" href={`/guardian/questions?edit=${q.id}`}>Editar</Link>
              <ArchiveButton url={`/api/v1/guardian/questions/${q.id}`} item="esta pregunta" /></span>
          </div>
        ))}
      </section>
    </main>
  );
}
