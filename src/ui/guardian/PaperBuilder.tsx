"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";

type Criterion = "A" | "B" | "C" | "D";
export type BuilderSlot =
  | { kind: "bank"; skillId: string; level: 1 | 2 | 3; count: number; criterion: Criterion; points: string }
  | { kind: "question"; questionId: string; criterion: Criterion; points: string };
type Opt = { id: string; name: string };

const CRITERIA: Criterion[] = ["A", "B", "C", "D"];
const CRIT_NAME: Record<Criterion, string> = { A: "A · Conocimiento", B: "B · Patrones", C: "C · Comunicación", D: "D · Aplicación" };
const num = (p: string) => Number(p.replace(",", ".")) || 0;

export function PaperBuilder({ initial, groups, questions }: {
  initial?: { id: string; name: string; minutes: number; slots: BuilderSlot[] };
  groups: { unit: string; skills: Opt[] }[];
  questions: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [minutes, setMinutes] = useState(initial?.minutes ?? 30);
  const [slots, setSlots] = useState<BuilderSlot[]>(initial?.slots ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const skillName = new Map(groups.flatMap((g) => g.skills.map((s) => [s.id, s.name] as const)));
  const qLabel = new Map(questions.map((q) => [q.id, q.label]));
  const count = slots.reduce((n, s) => n + (s.kind === "bank" ? s.count : 1), 0);
  const raw = slots.reduce((n, s) => n + num(s.points) * (s.kind === "bank" ? s.count : 1), 0);
  const move = (i: number, d: -1 | 1) => setSlots((xs) => { const ys = [...xs]; const j = i + d; if (j < 0 || j >= ys.length) return xs; [ys[i], ys[j]] = [ys[j]!, ys[i]!]; return ys; });
  const patch = (i: number, p: Partial<BuilderSlot>) => setSlots((xs) => xs.map((x, k) => (k === i ? ({ ...x, ...p } as BuilderSlot) : x)));

  return (
    <div className="grid">
      <section className="card grid" aria-labelledby="meta-h">
        <h2 id="meta-h" style={{ margin: 0 }}>Examen</h2>
        <label htmlFor="pb-name">Nombre</label>
        <input id="pb-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <label htmlFor="pb-min">Tiempo disponible (minutos, 5–90)</label>
        <input id="pb-min" type="number" min={5} max={90} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
      </section>

      <section className="card grid" aria-labelledby="slots-h">
        <div className="spread"><h2 id="slots-h" style={{ margin: 0 }}>Preguntas</h2>
          <span className="pill" aria-live="polite">{count} {count === 1 ? "pregunta" : "preguntas"} · {String(Math.round(raw * 100) / 100).replace(".", ",")} pts, ajustados sobre 10</span></div>
        {slots.length === 0 && <p className="muted">Añade un bloque del banco de preguntas o una pregunta tuya.</p>}
        <ol className="grid" style={{ paddingLeft: "1.2rem", margin: 0 }}>
          {slots.map((s, i) => (
            <li key={i} className="grid" style={{ gap: ".35rem", borderBottom: "1px solid var(--line)", paddingBottom: ".5rem" }}>
              <strong>{s.kind === "bank" ? `${s.count} de ${skillName.get(s.skillId) ?? s.skillId} · nivel ${s.level}` : `Propia: ${qLabel.get(s.questionId) ?? "pregunta eliminada"}`}</strong>
              <div className="row">
                {s.kind === "bank" && <label>Cantidad <input type="number" min={1} max={10} value={s.count} style={{ width: "4.5rem" }} onChange={(e) => patch(i, { count: Number(e.target.value) })} /></label>}
                {s.kind === "bank" && <label>Nivel <select value={s.level} onChange={(e) => patch(i, { level: Number(e.target.value) as 1 | 2 | 3 })}>{[1, 2, 3].map((l) => <option key={l} value={l}>{l}</option>)}</select></label>}
                <label>Criterio <select value={s.criterion} onChange={(e) => patch(i, { criterion: e.target.value as Criterion })}>{CRITERIA.map((c) => <option key={c} value={c}>{CRIT_NAME[c]}</option>)}</select></label>
                <label>Puntos cada una <input value={s.points} inputMode="decimal" style={{ width: "4.5rem" }} onChange={(e) => patch(i, { points: e.target.value })} /></label>
                <button type="button" className="btn ghost sm" aria-label={`Subir el bloque de preguntas ${i + 1}`} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="btn ghost sm" aria-label={`Bajar el bloque de preguntas ${i + 1}`} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="btn ghost sm" onClick={() => setSlots((xs) => xs.filter((_, k) => k !== i))}>Eliminar</button>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <form className="card grid" aria-labelledby="bank-h" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setSlots((xs) => [...xs, { kind: "bank", skillId: String(f.get("skill")), level: Number(f.get("level")) as 1 | 2 | 3, count: Number(f.get("count")), criterion: String(f.get("criterion")) as Criterion, points: "1" }]);
      }}>
        <h2 id="bank-h" style={{ margin: 0 }}>Añadir del banco de preguntas</h2>
        <p className="muted small" style={{ margin: 0 }}>Cada estudiante recibe números nuevos cada vez.</p>
        <label htmlFor="pb-skill">Habilidad</label>
        <select id="pb-skill" name="skill">{groups.map((g) => <optgroup key={g.unit} label={g.unit}>{g.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}</select>
        <div className="row">
          <label>Nivel <select name="level" defaultValue="2">{[1, 2, 3].map((l) => <option key={l} value={l}>{l}</option>)}</select></label>
          <label>Cuántas <input name="count" type="number" min={1} max={10} defaultValue={2} style={{ width: "4.5rem" }} /></label>
          <label>Criterio <select name="criterion">{CRITERIA.map((c) => <option key={c} value={c}>{CRIT_NAME[c]}</option>)}</select></label>
        </div>
        <div><button className="btn secondary">Añadir bloque</button></div>
      </form>

      <form className="card grid" aria-labelledby="own-h" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (!f.get("question")) return;
        setSlots((xs) => [...xs, { kind: "question", questionId: String(f.get("question")), criterion: String(f.get("criterion")) as Criterion, points: "1" }]);
      }}>
        <h2 id="own-h" style={{ margin: 0 }}>Añadir una de tus preguntas</h2>
        {questions.length === 0 ? <p className="muted small" style={{ margin: 0 }}>Todavía no tienes preguntas. <Link href="/guardian/questions">Escribe una</Link>.</p> : (
          <>
            <label htmlFor="pb-q">Pregunta</label>
            <select id="pb-q" name="question">{questions.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}</select>
            <label>Criterio <select name="criterion">{CRITERIA.map((c) => <option key={c} value={c}>{CRIT_NAME[c]}</option>)}</select></label>
            <div><button className="btn secondary">Añadir pregunta</button></div>
          </>
        )}
      </form>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="btn" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try {
            const body = { name, minutes, slots };
            const r = initial
              ? await apiFetch<{ id: string }>(`/api/v1/guardian/papers/${encodeURIComponent(initial.id)}`, { method: "PUT", body })
              : await apiFetch<{ id: string }>("/api/v1/guardian/papers", { body });
            router.push(`/guardian/papers/${encodeURIComponent(r.id)}`);
          } catch (e) { setError((e as ApiError).message); setBusy(false); }
        }}>{busy ? "Guardando…" : "Guardar examen"}</button>
        <Link className="btn ghost" href="/guardian/papers">Cancelar</Link>
      </div>
    </div>
  );
}
