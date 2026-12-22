"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";

export type FocusUnit = { id: string; name: string; skills: { id: string; name: string }[] };

/** Refuerzo: the guardian ticks the skills to push harder (e.g. the mistakes in a corrected school exam). */
export function FocusForm({ profileId, units, selected, superadas }: { profileId: string; units: FocusUnit[]; selected: string[]; superadas: string[] }) {
  const router = useRouter();
  const [chosen, setChosen] = useState(new Set(selected));
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toggle = (id: string) => setChosen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <form className="grid" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await apiFetch(`/api/v1/guardian/profiles/${profileId}/focus`, { method: "PUT", body: { skillIds: [...chosen] } });
        setError(null); setMsg("Refuerzo guardado. Se aplica desde la próxima misión."); router.refresh();
      } catch (err) { setMsg(null); setError((err as ApiError).message); }
    }}>
      <p className="muted small" style={{ margin: 0 }}>Las habilidades marcadas ocupan al menos un 30 % de cada misión hasta que estén dominadas. Úsalo con los fallos de los exámenes del colegio.</p>
      {units.map((u) => (
        <fieldset key={u.id} className="grid" style={{ gap: ".25rem" }}>
          <legend>{u.name}</legend>
          {u.skills.map((s) => (
            <label key={s.id} className="row nowrap small">
              <input type="checkbox" checked={chosen.has(s.id)} onChange={() => toggle(s.id)} /> {s.name}
              {superadas.includes(s.id) && <span className="pill teal">superada</span>}
            </label>
          ))}
        </fieldset>
      ))}
      {msg && <p className="small" role="status">{msg}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div><button className="btn secondary sm">Guardar refuerzo ({chosen.size})</button></div>
    </form>
  );
}
