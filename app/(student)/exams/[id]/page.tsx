import { notFound, redirect } from "next/navigation";
import { requireStudentPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { withTx } from "@/server/tx";
import { readSession } from "@/server/services/sessions";
import { examGet } from "@/server/services/exams";
import { getBlueprint, isBlueprintId } from "@/engine/exams";
import { ExamRunner, type ExamViewData } from "@/ui/exams/ExamRunner";

export const dynamic = "force-dynamic";
export const metadata = { title: "Simulacro" };

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireStudentPage();
  const { id } = await params;
  const s = await readSession(pool(), id, a.profileId).catch(() => null);
  if (!s) notFound();
  if (s.mode !== "exam") redirect(`/session/${id}`);
  const v = await withTx((c) => examGet(c, id, a.profileId));
  const title = v.paperName ?? (isBlueprintId(String(v.blueprintId)) ? getBlueprint(String(v.blueprintId) as Parameters<typeof getBlueprint>[0]).name : "Simulacro");
  return <ExamRunner initial={v as unknown as ExamViewData} title={title} userId={a.userId} />;
}
