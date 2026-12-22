import { notFound, redirect } from "next/navigation";
import { requireStudentPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { readSession, view } from "@/server/services/sessions";
import { loadSettings } from "@/server/services/model";
import { Player, type SessionView } from "@/ui/exercises/Player";

export const dynamic = "force-dynamic";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireStudentPage();
  const { id } = await params;
  const s = await readSession(pool(), id, a.profileId).catch(() => null);
  if (!s) notFound();
  if (s.mode === "exam") redirect(`/exams/${id}`);
  if (s.state === "completed" || s.state === "expired") redirect(`/review/${id}`);
  const v = await view(pool(), id, a.profileId);
  const settings = await loadSettings(pool(), a.profileId);
  return <Player initial={v as SessionView} userId={a.userId} timerPref={settings.timerPref} />;
}
