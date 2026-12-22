import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudentPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { progress } from "@/server/services/progress";
import { UNIT_BY_ID, type UnitId } from "@/curriculum/units";
import { StartSession } from "@/ui/shell/StartSession";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { new: "Nueva", calibrating: "Calibrando", learning: "Aprendiendo", mastered: "Dominada", review_due: "Repaso pendiente", remediation: "Necesita refuerzo" };

export default async function UnitPage({ params }: { params: Promise<{ unit: string }> }) {
  const a = await requireStudentPage();
  const { unit } = await params;
  const u = UNIT_BY_ID.get(unit as UnitId);
  if (!u) notFound();
  const pr = await progress(pool(), a.profileId, a.tz);
  const skills = pr.mastery.filter((m) => m.unit === u.id);
  const hasUnitTest = ["DEC", "FRA", "NAT", "INT", "DIV", "POW"].includes(u.id);
  return (
    <main className="page grid">
      <p className="small"><Link href="/train">← Todas las islas</Link></p>
      <h1>{u.island}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{u.name}</p>
      <div className="row">
        {skills.length > 0 && <StartSession body={{ mode: "practice", scope: { unit: u.id } }} label="Practicar esta isla" />}
        {hasUnitTest && <StartSession className="btn secondary" body={{ mode: "exam", scope: { blueprintId: `unit_${u.id}` } }} label="Control de la unidad" />}
      </div>
      <section className="card" aria-labelledby="skills">
        <h2 id="skills" style={{ marginTop: 0 }}>Habilidades</h2>
        {skills.length === 0 && <p className="muted">Tu tutor todavía no ha activado esta isla.</p>}
        {skills.map((m) => (
          <div key={m.skillId} className="skill-row">
            <div>
              <strong>{m.name}</strong>
              <div className="muted small">{STATUS[m.status] ?? m.status} · nivel {m.level} · {m.calibrating ? "calibrando" : `dominio ${m.score}/100`}</div>
            </div>
            <StartSession className="btn secondary sm" body={{ mode: "practice", scope: { skillIds: [m.skillId] } }} label="Practicar" />
          </div>
        ))}
      </section>
    </main>
  );
}
