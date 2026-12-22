import Link from "next/link";
import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { listPapers } from "@/server/services/papers";
import { PracticePaper, ArchiveButton } from "@/ui/guardian/Practice";
import { paperHref } from "@/ui/guardian/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Exámenes" };

export default async function PapersPage() {
  const a = await requireGuardianPage();
  const { papers } = await listPapers(pool(), a.familyId);
  const own = papers.filter((p) => p.custom);
  const builtIn = papers.filter((p) => !p.custom);
  const Row = ({ p }: { p: (typeof papers)[number] }) => (
    <div className="skill-row">
      <div><strong>{p.name}</strong><div className="muted small">{p.questions} {p.questions === 1 ? "pregunta" : "preguntas"} · {p.minutes} min</div></div>
      <span className="row nowrap">
        <Link className="btn ghost sm" href={paperHref(p.id)}>Vista previa</Link>
        <PracticePaper paperId={p.id} />
        <Link className="btn ghost sm" href={`/guardian/assignments?paper=${encodeURIComponent(p.id)}`}>Asignar</Link>
        {p.custom && <Link className="btn ghost sm" href={`${paperHref(p.id)}/edit`}>Editar</Link>}
        {p.custom && <ArchiveButton url={`/api/v1/guardian/papers/${encodeURIComponent(p.id)}`} item="este examen" />}
      </span>
    </div>
  );
  return (
    <main className="page grid">
      <h1>Exámenes</h1>
      <p className="muted" style={{ marginTop: 0 }}>Mira cualquier examen con sus respuestas, hazlo tú en práctica privada o asígnalo. Todos los exámenes se puntúan sobre 10 con los criterios A–D.</p>
      <div className="row"><Link className="btn" href="/guardian/papers/new">Nuevo examen</Link><Link className="btn secondary" href="/guardian/questions">Tus preguntas</Link></div>
      <section className="card" aria-labelledby="own-h">
        <h2 id="own-h" style={{ marginTop: 0 }}>Tus exámenes</h2>
        {own.length === 0 ? <p className="muted">Todavía no hay ninguno. Crea uno con el banco de preguntas y tus propias preguntas.</p> : own.map((p) => <Row key={p.id} p={p} />)}
      </section>
      <section className="card" aria-labelledby="built-h">
        <h2 id="built-h" style={{ marginTop: 0 }}>Exámenes incluidos</h2>
        {builtIn.map((p) => <Row key={p.id} p={p} />)}
      </section>
    </main>
  );
}
