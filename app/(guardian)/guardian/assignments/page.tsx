import { requireGuardianPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { listAssignments, listProfiles } from "@/server/services/guardian";
import { SKILLS, SKILL_BY_ID } from "@/curriculum/skills";
import { UNITS } from "@/curriculum/units";
import { AssignForm, AssignmentState } from "@/ui/guardian/Assignments";
import { listPapers } from "@/server/services/papers";

export const dynamic = "force-dynamic";
const STATE: Record<string, string> = { open: "abierta", done: "hecha", cancelled: "cancelada" };

export const metadata = { title: "Tareas" };

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ profile?: string; paper?: string }> }) {
  const a = await requireGuardianPage();
  const { profile, paper } = await searchParams;
  const { papers } = await listPapers(pool(), a.familyId);
  const { profiles } = await listProfiles(pool(), a);
  const { assignments } = await listAssignments(pool(), a);
  const alias = new Map(profiles.map((p) => [p.profileId, p.alias]));
  const groups = UNITS.map((u) => ({ unit: u.name, skills: SKILLS.filter((s) => s.unit === u.id).map((s) => ({ id: s.id, name: s.name })) }));
  return (
    <main className="page grid">
      <h1>Tareas</h1>
      {profiles.length === 0 ? <p className="muted">Añade primero un estudiante.</p> : (
        <AssignForm profiles={profiles.map((p) => ({ id: p.profileId, name: p.alias }))} groups={groups} papers={papers.map((p) => ({ id: p.id, name: p.name, minutes: p.minutes }))} initialPaper={papers.some((p) => p.id === paper) ? paper : undefined} initialProfile={profiles.some((p) => p.profileId === profile) ? profile : undefined} />
      )}
      <section className="card" aria-labelledby="list-h">
        <h2 id="list-h" style={{ marginTop: 0 }}>Todas las tareas</h2>
        {assignments.length === 0 && <p className="muted">Todavía no hay ninguna.</p>}
        {assignments.map((x) => (
          <div key={x.id} className="skill-row">
            <div><strong>{x.label ?? x.paperName ?? x.skillIds.map((s: string) => SKILL_BY_ID.get(s)?.name ?? s).join(", ")}</strong>
              <div className="muted small">{alias.get(x.profileId)} · {STATE[x.state] ?? x.state}{x.dueDate ? ` · para el ${x.dueDate}` : ""}{x.paperId ? ` · examen${x.label ? `: ${x.paperName}` : ""}${x.timed ? ", con tiempo" : ", sin tiempo"}` : ""}{x.source === "exam" ? " · creada tras un examen" : ""}</div></div>
            <AssignmentState id={x.id} state={x.state} />
          </div>
        ))}
      </section>
    </main>
  );
}
