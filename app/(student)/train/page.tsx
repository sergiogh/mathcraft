import Link from "next/link";
import { requireStudentPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { progress } from "@/server/services/progress";
import { UNITS } from "@/curriculum/units";
import { ARI_SKILLS } from "@/curriculum/arithmetic";
import { Island } from "@/ui/brand/Island";
import { HUE } from "@/ui/progress/hues";
import { StartSession } from "@/ui/shell/StartSession";

export const dynamic = "force-dynamic";
export const metadata = { title: "Entrenar" };

export default async function TrainPage() {
  const a = await requireStudentPage();
  const pr = await progress(pool(), a.profileId, a.tz);
  const units = UNITS.map((u) => {
    const ms = pr.mastery.filter((m) => m.unit === u.id);
    const known = ms.filter((m) => !m.calibrating);
    return { ...u, skills: ms.length, score: known.length ? Math.round(known.reduce((s, m) => s + m.score, 0) / known.length) : null };
  }).filter((u) => u.skills > 0);
  return (
    <main className="page grid">
      <h1>Entrenar</h1>
      <section className="card grid" aria-labelledby="quick">
        <h2 id="quick" style={{ margin: 0 }}>Entrenamiento rápido</h2>
        <div className="row">
          <StartSession body={{ mode: "retry" }} label="Laboratorio de errores" />
          <StartSession className="btn secondary" body={{ mode: "review" }} label="Repasar habilidades pendientes" />
          <StartSession className="btn secondary" body={{ mode: "practice", scope: { skillIds: ARI_SKILLS } }} label="Cálculo rápido" />
        </div>
        <p className="muted small" style={{ margin: 0 }}>El laboratorio de errores te devuelve preguntas parecidas a las que fallaste. Corregirlas cuenta.</p>
      </section>
      <section aria-labelledby="units">
        <h2 id="units">Islas</h2>
        <div className="islands">
          {units.map((u) => (
            <Link key={u.id} href={`/train/${u.id}`} className="island-link">
              <Island hue={HUE[u.id]!} mastery={u.score} size={100} label={`${u.island}: ${u.score === null ? "sin explorar" : `dominio ${u.score}`}`} />
              <span>{u.name}</span><span className="muted small">{u.score === null ? "Nueva" : `${u.score}/100`}</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
