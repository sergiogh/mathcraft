import Link from "next/link";
import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { listProfiles } from "@/server/services/guardian";
import { alerts } from "@/server/services/progress";
import { Avatar } from "@/ui/brand/Avatar";
import { AddStudent } from "@/ui/guardian/AddStudent";

export const dynamic = "force-dynamic";
export const metadata = { title: "Grupo" };

const ago = (iso: string | null) => {
  if (!iso) return "todavía no";
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return d === 0 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`;
};

export default async function GuardianHome() {
  const a = await requireGuardianPage();
  const { profiles, family } = await listProfiles(pool(), a);
  const withAlerts = await Promise.all(profiles.map(async (p) => ({ ...p, alerts: await alerts(pool(), p.profileId) })));
  return (
    <main className="page grid">
      <div><h1 style={{ marginBottom: 0 }}>{family.name}</h1><p className="muted" style={{ margin: 0 }}>Tu grupo{a.isAdmin ? <> · <Link href="/admin">Administrar grupos y tutores</Link></> : null}</p></div>
      {withAlerts.length === 0 && <p className="muted">Todavía no hay estudiantes. Añade uno más abajo: recibirás un enlace de acceso de un solo uso para entregárselo.</p>}
      {withAlerts.map((p) => (
        <section key={p.profileId} className="card grid" aria-labelledby={`p-${p.profileId}`}>
          <div className="spread">
            <div className="row nowrap"><Avatar id={p.avatarId} size={44} /><div>
              <h2 id={`p-${p.profileId}`} style={{ margin: 0, fontSize: "1.15rem" }}>{p.alias}</h2>
              <span className="muted small">{p.setupPending ? "Enlace de acceso sin usar" : `Última práctica: ${ago(p.lastActive)} · racha de ${p.streak} ${p.streak === 1 ? "día" : "días"}`}</span>
            </div></div>
            <Link className="btn secondary sm" href={`/guardian/profiles/${p.profileId}`}>Abrir informe</Link>
          </div>
          {p.alerts.length > 0 && (
            <div role="list" aria-label={`Alertas de ${p.alias}`} className="grid" style={{ gap: ".3rem" }}>
              {p.alerts.map((al, i) => <div role="listitem" key={i} className="alert small">{al.detail}</div>)}
            </div>
          )}
        </section>
      ))}
      <AddStudent />
    </main>
  );
}
