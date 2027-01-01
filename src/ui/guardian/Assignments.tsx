"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";

type Opt = { id: string; name: string };
export function AssignForm({ profiles, groups, papers, initialProfile, initialPaper }: {
  profiles: Opt[]; groups: { unit: string; skills: Opt[] }[]; papers: (Opt & { minutes: number })[]; initialProfile?: string; initialPaper?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [what, setWhat] = useState<"skills" | "paper">(initialPaper ? "paper" : "skills");
  return (
    <form className="card grid" aria-labelledby="new-h" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      const common = { profileId: String(f.get("profile")), dueDate: f.get("due") ? String(f.get("due")) : null, label: f.get("label") ? String(f.get("label")) : null };
      const skillIds = f.getAll("skills").map(String);
      if (what === "skills" && !skillIds.length) { setError("Elige al menos una habilidad."); return; }
      try {
        await apiFetch("/api/v1/guardian/assignments", { body: what === "skills" ? { ...common, skillIds } : { ...common, paperId: String(f.get("paper")), timed: f.get("timed") === "on" } });
        setError(null); setOk(true); form.reset(); router.refresh();
      } catch (err) { setError((err as ApiError).message); setOk(false); }
    }}>
      <h2 id="new-h" style={{ margin: 0 }}>Asignar</h2>
      <label htmlFor="as-profile">Estudiante</label>
      <select id="as-profile" name="profile" defaultValue={initialProfile ?? profiles[0]?.id}>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <fieldset className="row"><legend>Qué</legend>
        <label className="row"><input type="radio" name="what" checked={what === "skills"} onChange={() => setWhat("skills")} /> Practicar habilidades</label>
        <label className="row"><input type="radio" name="what" checked={what === "paper"} onChange={() => setWhat("paper")} /> Un examen</label>
      </fieldset>
      {what === "skills" ? (<>
        <label htmlFor="as-skills">Habilidades (mantén Ctrl/Cmd para elegir varias)</label>
        <select id="as-skills" name="skills" multiple size={8}>
          {groups.map((g) => <optgroup key={g.unit} label={g.unit}>{g.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
        </select>
      </>) : (<>
        <label htmlFor="as-paper">Examen</label>
        <select id="as-paper" name="paper" defaultValue={initialPaper}>{papers.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.minutes} min</option>)}</select>
        <label className="row"><input type="checkbox" name="timed" defaultChecked /> Con tiempo (el estudiante no puede desactivar el cronómetro)</label>
      </>)}
      <label htmlFor="as-label">Título (opcional)</label>
      <input id="as-label" name="label" maxLength={80} />
      <label htmlFor="as-due">Fecha de entrega (opcional)</label>
      <input id="as-due" name="due" type="date" />
      {error && <p className="error" role="alert">{error}</p>}
      {ok && <p role="status" className="small">Asignada. Aparece en la pantalla Hoy del estudiante.</p>}
      <div><button className="btn">Asignar</button></div>
    </form>
  );
}

export function AssignmentState({ id, state }: { id: string; state: string }) {
  const router = useRouter();
  if (state !== "open") return null;
  const set = async (s: "done" | "cancelled") => { await apiFetch(`/api/v1/guardian/assignments/${id}`, { method: "PATCH", body: { state: s } }).catch(() => {}); router.refresh(); };
  return <span className="row nowrap"><button className="btn secondary sm" onClick={() => void set("done")}>Marcar como hecha</button><button className="btn ghost sm" onClick={() => void set("cancelled")}>Cancelar</button></span>;
}
