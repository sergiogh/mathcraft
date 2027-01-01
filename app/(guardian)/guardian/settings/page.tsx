import Link from "next/link";
import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { getSettings, listProfiles } from "@/server/services/guardian";
import { UNITS } from "@/curriculum/units";
import { DataActions, ProfileSettings } from "@/ui/guardian/Settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ajustes" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ profile?: string }> }) {
  const a = await requireGuardianPage();
  const { profile } = await searchParams;
  const { profiles } = await listProfiles(pool(), a);
  const current = profiles.find((p) => p.profileId === profile) ?? profiles[0];
  if (!current) return <main className="page"><h1>Ajustes</h1><p className="muted">Añade primero un estudiante.</p></main>;
  const s = await getSettings(pool(), a, current.profileId);
  return (
    <main className="page grid">
      <h1>Ajustes</h1>
      {profiles.length > 1 && (
        <nav aria-label="Estudiante" className="row">
          {profiles.map((p) => <Link key={p.profileId} href={`/guardian/settings?profile=${p.profileId}`} aria-current={p.profileId === current.profileId ? "page" : undefined} className={`btn sm ${p.profileId === current.profileId ? "" : "secondary"}`}>{p.alias}</Link>)}
        </nav>
      )}
      <p className="muted" style={{ margin: 0 }}>{current.alias} · correo de acceso {current.email}</p>
      <ProfileSettings key={current.profileId} profileId={current.profileId} initial={s} units={UNITS.map((u) => ({ id: u.id, name: u.name }))} />
      <DataActions key={`d-${current.profileId}`} profileId={current.profileId} alias={current.alias} />
    </main>
  );
}
