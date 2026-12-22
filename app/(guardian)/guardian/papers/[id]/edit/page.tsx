import Link from "next/link";
import { notFound } from "next/navigation";
import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { getPaper, listQuestions } from "@/server/services/papers";
import { PaperBuilder, type BuilderSlot } from "@/ui/guardian/PaperBuilder";
import { skillGroups, shortText, paperHref } from "@/ui/guardian/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Editar examen" };

export default async function EditPaper({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireGuardianPage();
  const id = decodeURIComponent((await params).id);
  const p = await getPaper(pool(), a.familyId, id).catch(() => null);
  if (!p || !p.custom) notFound();
  const { questions } = await listQuestions(pool(), a.familyId);
  return (
    <main className="page grid">
      <p className="small"><Link href={paperHref(p.id)}>← {p.name}</Link></p>
      <h1>Editar examen</h1>
      <PaperBuilder initial={{ id: p.id, name: p.name, minutes: p.minutes, slots: p.slots as BuilderSlot[] }} groups={skillGroups(true)}
        questions={questions.map((q) => ({ id: q.id, label: shortText(q.prompt) }))} />
    </main>
  );
}
