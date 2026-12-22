import Link from "next/link";
import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { listQuestions } from "@/server/services/papers";
import { PaperBuilder } from "@/ui/guardian/PaperBuilder";
import { skillGroups, shortText } from "@/ui/guardian/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nuevo examen" };

export default async function NewPaper() {
  const a = await requireGuardianPage();
  const { questions } = await listQuestions(pool(), a.familyId);
  return (
    <main className="page grid">
      <p className="small"><Link href="/guardian/papers">← Exámenes</Link></p>
      <h1>Nuevo examen</h1>
      <PaperBuilder groups={skillGroups(true)} questions={questions.map((q) => ({ id: q.id, label: shortText(q.prompt) }))} />
    </main>
  );
}
