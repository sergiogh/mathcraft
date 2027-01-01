import { notFound } from "next/navigation";
import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { listGroups } from "@/server/services/admin";
import { AdminConsole } from "@/ui/admin/AdminConsole";

export const dynamic = "force-dynamic";
export const metadata = { title: "Administración" };

export default async function AdminPage() {
  const a = await requireGuardianPage();
  if (!a.isAdmin) notFound();
  const { groups } = await listGroups(pool());
  return (
    <main className="page grid">
      <div><h1 style={{ marginBottom: 0 }}>Grupos y tutores</h1>
        <p className="muted" style={{ margin: 0 }}>Cada grupo (una clase, una familia, un grupo de amistades) tiene sus tutores. Un tutor solo ve a los estudiantes de su grupo.</p></div>
      <AdminConsole groups={groups} myGroupId={a.familyId} />
    </main>
  );
}
