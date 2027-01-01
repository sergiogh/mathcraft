"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";

type Require = "any" | "integer" | "decimal" | "reducedFraction";
type Choice = { text: string; correct: boolean };
export type QuestionInitial = {
  id: string; skillId: string; level: 1 | 2 | 3; prompt: string; workedSolution: string[];
  answer: { kind: "number"; display: string; require: Require } | { kind: "choice"; choices: Choice[] };
};
type Opt = { id: string; name: string };

const REQUIRE: { id: Require; name: string }[] = [
  { id: "any", name: "Cualquier forma equivalente (0,75 = 3/4)" },
  { id: "integer", name: "Número entero" },
  { id: "decimal", name: "Número decimal" },
  { id: "reducedFraction", name: "Fracción irreducible" },
];

export function QuestionForm({ groups, initial }: { groups: { unit: string; skills: Opt[] }[]; initial?: QuestionInitial }) {
  const router = useRouter();
  const [kind, setKind] = useState<"number" | "choice">(initial?.answer.kind ?? "number");
  const [value, setValue] = useState(initial?.answer.kind === "number" ? initial.answer.display : "");
  const [require, setRequire] = useState<Require>(initial?.answer.kind === "number" ? initial.answer.require : "any");
  const [choices, setChoices] = useState<Choice[]>(initial?.answer.kind === "choice" ? initial.answer.choices : [{ text: "", correct: true }, { text: "", correct: false }, { text: "", correct: false }]);
  const [probe, setProbe] = useState("");
  const [probeResult, setProbeResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  return (
    <form className="card grid" aria-labelledby="qf-h" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      const body = {
        skillId: String(f.get("skill")), level: Number(f.get("level")), prompt: String(f.get("prompt")),
        answer: kind === "number" ? { kind, value, require } : { kind, choices: choices.filter((c) => c.text.trim()) },
        workedSolution: String(f.get("solution") ?? "").split("\n").map((s) => s.trim()).filter(Boolean),
      };
      try {
        if (initial) await apiFetch(`/api/v1/guardian/questions/${initial.id}`, { method: "PUT", body });
        else await apiFetch("/api/v1/guardian/questions", { body });
        setError(null); setOk(initial ? "Guardada." : "Pregunta añadida. Úsala en un examen desde Exámenes.");
        if (initial) router.push("/guardian/questions");
        else { form.reset(); setValue(""); setChoices([{ text: "", correct: true }, { text: "", correct: false }, { text: "", correct: false }]); setProbeResult(null); router.refresh(); }
      } catch (err) { setError((err as ApiError).message); setOk(null); }
    }}>
      <h2 id="qf-h" style={{ margin: 0 }}>{initial ? "Editar pregunta" : "Nueva pregunta"}</h2>
      <label htmlFor="qf-prompt">Enunciado de la pregunta</label>
      <textarea id="qf-prompt" name="prompt" required maxLength={600} rows={3} defaultValue={initial?.prompt} />
      <div className="row">
        <label>Habilidad <select name="skill" defaultValue={initial?.skillId}>{groups.map((g) => <optgroup key={g.unit} label={g.unit}>{g.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}</select></label>
        <label>Nivel <select name="level" defaultValue={initial?.level ?? 2}>{[1, 2, 3].map((l) => <option key={l} value={l}>{l}</option>)}</select></label>
      </div>
      <fieldset className="grid"><legend>Tipo de respuesta</legend>
        <label className="row"><input type="radio" name="kind" checked={kind === "number"} onChange={() => setKind("number")} /> Un número o una fracción</label>
        <label className="row"><input type="radio" name="kind" checked={kind === "choice"} onChange={() => setKind("choice")} /> Opción múltiple</label>
      </fieldset>
      {kind === "number" ? (
        <div className="grid">
          <label htmlFor="qf-value">Respuesta correcta (por ejemplo 2,5 o 3/4)</label>
          <input id="qf-value" value={value} maxLength={32} inputMode="decimal" onChange={(e) => { setValue(e.target.value); setProbeResult(null); }} />
          <label htmlFor="qf-req">La respuesta debe ser</label>
          <select id="qf-req" value={require} onChange={(e) => { setRequire(e.target.value as Require); setProbeResult(null); }}>{REQUIRE.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
          <div className="row">
            <label htmlFor="qf-probe">Prueba la respuesta: escribe lo que podría escribir un estudiante</label>
            <input id="qf-probe" value={probe} maxLength={32} style={{ width: "8rem" }} onChange={(e) => setProbe(e.target.value)} />
            <button type="button" className="btn secondary sm" onClick={async () => {
              try { setProbeResult((await apiFetch<{ message: string }>("/api/v1/guardian/questions/check", { body: { value, require, text: probe } })).message); }
              catch (err) { setProbeResult((err as ApiError).message); }
            }}>Comprobar</button>
          </div>
          {probeResult && <p role="status" className="small" style={{ margin: 0 }}>{probeResult}</p>}
        </div>
      ) : (
        <fieldset className="grid"><legend>Opciones (marca la correcta)</legend>
          {choices.map((c, i) => (
            <div key={i} className="row">
              <input type="radio" name="correct" aria-label={`La opción ${i + 1} es la correcta`} checked={c.correct} onChange={() => setChoices((xs) => xs.map((x, k) => ({ ...x, correct: k === i })))} />
              <input aria-label={`Opción ${i + 1}`} value={c.text} maxLength={80} onChange={(e) => setChoices((xs) => xs.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))} />
              {choices.length > 2 && <button type="button" className="btn ghost sm" aria-label={`Eliminar la opción ${i + 1}`} onClick={() => setChoices((xs) => { const ys = xs.filter((_, k) => k !== i); return ys.some((y) => y.correct) ? ys : ys.map((y, k) => ({ ...y, correct: k === 0 })); })}>Eliminar</button>}
            </div>
          ))}
          {choices.length < 6 && <div><button type="button" className="btn ghost sm" onClick={() => setChoices((xs) => [...xs, { text: "", correct: false }])}>Añadir opción</button></div>}
          <p className="muted small" style={{ margin: 0 }}>Las opciones se mezclan para cada estudiante.</p>
        </fieldset>
      )}
      <label htmlFor="qf-sol">Solución paso a paso (opcional, un paso por línea)</label>
      <textarea id="qf-sol" name="solution" rows={3} defaultValue={initial?.workedSolution.join("\n")} />
      {error && <p className="error" role="alert">{error}</p>}
      {ok && <p role="status" className="small">{ok}</p>}
      <div className="row"><button className="btn">{initial ? "Guardar" : "Añadir pregunta"}</button>{initial && <Link className="btn ghost" href="/guardian/questions">Cancelar</Link>}</div>
    </form>
  );
}
