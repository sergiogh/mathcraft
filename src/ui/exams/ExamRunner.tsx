"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { ExercisePublic } from "@/engine/types";
import { apiFetch, type ApiError } from "@/client/api";
import { AnswerField } from "@/ui/inputs/AnswerField";
import { isEmpty, type PartValue } from "@/ui/inputs/types";
import { Prompt } from "@/ui/exercises/Prompt";
import { partsOf } from "@/ui/exercises/parts";
import { fmt80, levelsLine, levelsOf } from "@/ui/exams/levels";
import { openOutbox, type Outbox } from "@/client/outbox";

export type ExamItem = { itemId: string; position: number; criterion: string; points: string; flagged: boolean; exercise: ExercisePublic; drafts: Record<string, { input: unknown; revision: number }> };
export type ExamResult = { raw: string; max: string; grade10: number; attemptIndex: number; byCriterion: Record<string, { points: string; max: string; pct: number | null }>; remediationSkills: string[]; xp: number };
export type ExamViewData = { sessionId: string; state: string; blueprintId: string; minutes: number; deadlineAt: string | null; serverNow: string; items: ExamItem[]; result?: ExamResult };

const CRIT: Record<string, string> = { A: "Conocimiento y comprensión", B: "Investigación de patrones", C: "Comunicación", D: "Aplicación de las matemáticas en contextos de la vida real" };
const SAVE_DELAY = 700;
const key = (itemId: string, partId: string) => `${itemId}|${partId}`;
const fmtPoints = (s: string) => {
  const [n, d] = s.split("/");
  const v = d ? Number(n) / Number(d) : Number(n);
  return (Math.round(v * 100) / 100).toString().replace(".", ",");
};

function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Exam mode: free navigation, flags, scratchpad, autosaved drafts with optimistic revisions, single submit. */
type LocalDraft = { input: PartValue; baseRev: number } | undefined;

export function ExamRunner({ initial, title, userId }: { initial: ExamViewData; title: string; userId: string }) {
  const [data, setData] = useState(initial);
  const [idx, setIdx] = useState(0);
  const [values, setValues] = useState<Record<string, PartValue | undefined>>(() => {
    const v: Record<string, PartValue | undefined> = {};
    for (const it of initial.items) for (const [p, d] of Object.entries(it.drafts)) v[key(it.itemId, p)] = d.input as PartValue;
    return v;
  });
  const [flags, setFlags] = useState<Record<string, boolean>>(() => Object.fromEntries(initial.items.map((i) => [i.itemId, i.flagged])));
  const [saveState, setSaveState] = useState<"saved" | "saving" | "offline" | "error">("saved");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [scratch, setScratch] = useState("");

  const revs = useRef<Record<string, number>>({});
  const dirty = useRef<Map<string, { itemId: string; partId: string }>>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valuesRef = useRef(values);
  const flushing = useRef<Promise<boolean> | null>(null);
  const [skew] = useState(() => Date.parse(initial.serverNow) - Date.now());
  const finishing = useRef(false);

  const boxRef = useRef<Outbox | null>(null);
  const localKey = useCallback((k: string) => `exam:${initial.sessionId}:${k}`, [initial.sessionId]);
  const restored = useRef(false);

  useEffect(() => {
    for (const it of initial.items) for (const [p, d] of Object.entries(it.drafts)) revs.current[key(it.itemId, p)] = d.revision;
  }, [initial]);
  useEffect(() => { valuesRef.current = values; }, [values]);

  const closed = data.state !== "in_progress";
  const items = data.items;
  const item = items[idx];
  const parts = useMemo(() => (item ? partsOf(item.exercise) : []), [item]);
  const answered = (it: ExamItem) => partsOf(it.exercise).some((p) => !isEmpty(values[key(it.itemId, p.id)]));

  /** Push every dirty part; on a stale revision adopt the server's and resend once (this tab holds the latest typing). */
  const flushDrafts = useCallback(async (): Promise<boolean> => {
    if (flushing.current) return flushing.current;
    const run = (async () => {
      if (!dirty.current.size) return true;
      setSaveState("saving");
      for (const [k, d] of [...dirty.current]) {
        const input = valuesRef.current[k];
        if (!input) { dirty.current.delete(k); continue; }
        const send = (revision: number) => apiFetch<{ revision: number; late: boolean; stored: boolean }>(`/api/v1/sessions/${initial.sessionId}/answers`, { method: "PUT", body: { itemId: d.itemId, partId: d.partId, input, revision } });
        try {
          let r;
          try { r = await send((revs.current[k] ?? 0) + 1); }
          catch (e) {
            if ((e as ApiError).error !== "stale_revision") throw e;
            const fresh = await apiFetch<ExamViewData>(`/api/v1/sessions/${initial.sessionId}`);
            const it = fresh.items.find((x) => x.itemId === d.itemId);
            revs.current[k] = it?.drafts[d.partId]?.revision ?? 0;
            r = await send(revs.current[k] + 1);
          }
          revs.current[k] = r.revision;
          if (valuesRef.current[k] === input) { dirty.current.delete(k); void boxRef.current?.saveDraft(localKey(k), undefined).catch(() => {}); }
        } catch (e) {
          const err = e as ApiError;
          setSaveState(err.status ? "error" : "offline");
          if (err.status && err.status !== 409) setError(err.message);
          return false;
        }
      }
      setSaveState("saved");
      return dirty.current.size === 0;
    })();
    flushing.current = run;
    try { return await run; } finally { flushing.current = null; }
  }, [initial.sessionId, localKey]);

  // Every keystroke is also kept in IndexedDB, so a reload or a closed tab while offline loses nothing.
  // On open, a local draft wins only if it was based on the revision the server still has.
  useEffect(() => {
    if (restored.current || initial.state !== "in_progress") return;
    restored.current = true;
    openOutbox(userId).then(async (box) => {
      boxRef.current = box;
      const back: Record<string, PartValue> = {};
      for (const it of initial.items) for (const p of partsOf(it.exercise)) {
        const k = key(it.itemId, p.id);
        const d = (await box.draft(localKey(k)).catch(() => undefined)) as LocalDraft;
        const server = it.drafts[p.id];
        if (!d?.input || d.baseRev < (server?.revision ?? 0)) continue;
        if (JSON.stringify(server?.input) === JSON.stringify(d.input)) continue;
        back[k] = d.input;
        dirty.current.set(k, { itemId: it.itemId, partId: p.id });
      }
      if (Object.keys(back).length) {
        valuesRef.current = { ...valuesRef.current, ...back };
        setValues((v) => ({ ...v, ...back }));
        void flushDrafts();
      }
    }).catch(() => {});
  }, [initial, userId, localKey, flushDrafts]);

  const change = (itemId: string, partId: string, v: PartValue) => {
    const k = key(itemId, partId);
    void boxRef.current?.saveDraft(localKey(k), { input: v, baseRev: revs.current[k] ?? 0 }).catch(() => {});
    setValues((s) => ({ ...s, [k]: v }));
    valuesRef.current = { ...valuesRef.current, [k]: v };
    dirty.current.set(k, { itemId, partId });
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushDrafts(), SAVE_DELAY);
  };

  useEffect(() => {
    const on = () => void flushDrafts();
    const hide = () => { if (document.visibilityState === "hidden") void flushDrafts(); };
    window.addEventListener("online", on);
    document.addEventListener("visibilitychange", hide);
    const retry = setInterval(() => { if (dirty.current.size) void flushDrafts(); }, 10_000);
    return () => { window.removeEventListener("online", on); document.removeEventListener("visibilitychange", hide); clearInterval(retry); };
  }, [flushDrafts]);

  /** Wait for a save in flight, then send whatever changed meanwhile; true only when nothing is left unsaved. */
  const flushAll = useCallback(async (): Promise<boolean> => {
    for (let i = 0; i < 3; i++) {
      if (flushing.current) await flushing.current;
      if (!(await flushDrafts())) return false;
      if (!dirty.current.size) return true;
    }
    return dirty.current.size === 0;
  }, [flushDrafts]);

  const submit = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setBusy(true); setError(null);
    if (timer.current) clearTimeout(timer.current);
    const saved = await flushAll();
    // With time left, never hand in over unsaved answers: the server grades only what it has.
    const timeLeft = !initial.deadlineAt || Date.now() + skew < Date.parse(initial.deadlineAt);
    if (!saved && timeLeft) {
      setError("No se han podido guardar todas tus respuestas, así que todavía no se ha entregado. Revisa la conexión y vuelve a pulsar Entregar.");
      setBusy(false); finishing.current = false; return;
    }
    try {
      await apiFetch(`/api/v1/sessions/${initial.sessionId}/finish`, { method: "POST", body: {} });
    } catch (e) {
      const err = e as ApiError;
      if (err.error !== "session_closed") { setError(err.status ? err.message : "Estás sin conexión. Tus respuestas están guardadas aquí; vuelve a entregar cuando tengas conexión."); setBusy(false); finishing.current = false; return; }
    }
    const v = await apiFetch<ExamViewData>(`/api/v1/sessions/${initial.sessionId}`).catch(() => null);
    if (v) setData(v);
    setConfirming(false); setBusy(false);
  }, [flushAll, initial.sessionId, initial.deadlineAt, skew]);

  const deadline = data.deadlineAt ? Date.parse(data.deadlineAt) : null;
  const left = deadline !== null ? deadline - (now + skew) : null;
  useEffect(() => {
    if (closed || deadline === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [closed, deadline]);
  useEffect(() => {
    if (!closed && left !== null && left <= 0) queueMicrotask(() => void submit());
  }, [closed, left, submit]);

  const toggleFlag = async (itemId: string) => {
    const next = !flags[itemId];
    setFlags((f) => ({ ...f, [itemId]: next }));
    try { await apiFetch(`/api/v1/sessions/${initial.sessionId}/answers`, { method: "PATCH", body: { itemId, flagged: next } }); }
    catch { setFlags((f) => ({ ...f, [itemId]: !next })); }
  };

  if (data.result) return <ExamResultView r={data.result} sessionId={data.sessionId} title={title} />;
  if (closed) return <main className="page"><h1>{title}</h1><p>Este examen está cerrado.</p><Link className="btn" href="/challenges">Volver</Link></main>;
  if (!item) return null;

  const unanswered = items.filter((it) => !answered(it)).length;
  const flagged = items.filter((it) => flags[it.itemId]).length;
  const lowTime = left !== null && left < 5 * 60_000;

  return (
    <main className="page grid exam">
      <div className="spread">
        <h1 style={{ margin: 0, fontSize: "1.3rem" }}>{title}</h1>
        <div className="row nowrap">
          <span className="muted small" role="status" aria-live="polite">{saveState === "saved" ? "Todas las respuestas guardadas" : saveState === "saving" ? "Guardando…" : saveState === "offline" ? "Sin conexión: respuestas guardadas aquí" : "Sin guardar"}</span>
          {left !== null && <span className={`pill ${lowTime ? "coral" : ""}`} aria-label={`Tiempo restante: ${clock(left)}`} role="timer" suppressHydrationWarning>{clock(left)}</span>}
        </div>
      </div>

      <nav aria-label="Preguntas" className="exam-nav">
        {items.map((it, i) => (
          <button key={it.itemId} type="button" className={`qbtn${i === idx ? " current" : ""}${answered(it) ? " done" : ""}`} aria-current={i === idx ? "step" : undefined}
            aria-label={`Pregunta ${i + 1}${answered(it) ? ", respondida" : ""}${flags[it.itemId] ? ", marcada" : ""}`} onClick={() => setIdx(i)}>
            {i + 1}{flags[it.itemId] ? <span aria-hidden="true">⚑</span> : null}
          </button>
        ))}
      </nav>

      <div className="player-cols">
        <section className="card grid" aria-labelledby="exam-q">
          <div className="spread">
            <h2 id="exam-q" style={{ margin: 0, fontSize: "1.05rem" }}>Pregunta {idx + 1} de {items.length} <span className="muted small">· criterio {item.criterion} · {fmtPoints(item.points)} pts</span></h2>
            <button type="button" className="btn secondary sm" aria-pressed={!!flags[item.itemId]} onClick={() => void toggleFlag(item.itemId)}>{flags[item.itemId] ? "Quitar marca" : "Marcar para revisar"}</button>
          </div>
          <Prompt ex={item.exercise} />
          <div className="answer grid">
            {parts.map((p) => (
              <AnswerField key={`${item.itemId}-${p.id}`} id={`x-${item.itemId}-${p.id}`} label={p.label} interaction={p.interaction} choices={p.choices} items={p.items} unit={p.unit}
                value={values[key(item.itemId, p.id)]} onChange={(v) => change(item.itemId, p.id, v)} disabled={busy} />
            ))}
          </div>
          <div className="spread">
            <button type="button" className="btn secondary" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>Anterior</button>
            {idx < items.length - 1
              ? <button type="button" className="btn" onClick={() => setIdx(idx + 1)}>Siguiente</button>
              : <button type="button" className="btn teal" onClick={() => setConfirming(true)}>Revisar y entregar</button>}
          </div>
        </section>
        <aside className="card grid" aria-label="Espacio de trabajo">
          <label htmlFor="exam-scratch" className="small"><strong>Espacio de trabajo</strong> <span className="muted">(no se califica ni se guarda)</span></label>
          <textarea id="exam-scratch" rows={8} value={scratch} onChange={(e) => setScratch(e.target.value)} />
        </aside>
      </div>

      {confirming && (
        <div className="card grid" role="dialog" aria-modal="false" aria-labelledby="confirm-h">
          <h2 id="confirm-h" style={{ margin: 0 }}>¿Entregar el examen?</h2>
          <p style={{ margin: 0 }}>{unanswered ? `${unanswered} ${unanswered === 1 ? "pregunta sin responder" : "preguntas sin responder"}.` : "Todas las preguntas tienen respuesta."}{flagged ? ` ${flagged} ${flagged === 1 ? "marcada" : "marcadas"}.` : ""} Después no podrás cambiar las respuestas.</p>
          <div className="row">
            <button type="button" className="btn teal" disabled={busy} onClick={() => void submit()}>{busy ? "Entregando…" : "Entregar examen"}</button>
            <button type="button" className="btn secondary" disabled={busy} onClick={() => setConfirming(false)}>Seguir trabajando</button>
          </div>
        </div>
      )}
      {!confirming && <p><button type="button" className="btn secondary sm" onClick={() => setConfirming(true)}>Entregar examen</button></p>}
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}

function ExamResultView({ r, sessionId, title }: { r: ExamResult; sessionId: string; title: string }) {
  return (
    <main className="page grid">
      <h1>{title}</h1>
      <section className="card grid" aria-labelledby="res">
        <h2 id="res" style={{ margin: 0 }}>Resultado</h2>
        <p className="index-card" style={{ margin: 0 }}><span className="big">{levelsLine(r.byCriterion) || "—"}</span>
          <span className="muted small">Nivel de 0 a 8 por criterio, como en la rúbrica del colegio · intento {r.attemptIndex}{r.xp ? ` · +${r.xp} XP` : ""}</span></p>
        <table className="data">
          <caption className="sr-only">Nivel por criterio</caption>
          <thead><tr><th scope="col">Criterio</th><th scope="col">Puntos</th><th scope="col">Nivel</th></tr></thead>
          <tbody>{levelsOf(r.byCriterion).map((c) => (
            <tr key={c.k}><th scope="row">{c.k} · {CRIT[c.k]}</th><td>{c.level === null ? "—" : `${fmt80(c.points80)} / 80`}</td><td>{c.level === null ? "Sin preguntas" : `${c.level} · ${c.band}`}</td></tr>))}</tbody>
        </table>
        {r.remediationSkills.length > 0 && <p className="muted small" style={{ margin: 0 }}>Tienes una serie de práctica para las partes más flojas esperándote en Hoy.</p>}
        <div className="row"><Link className="btn" href={`/review/${sessionId}`}>Ver todas las respuestas</Link><Link className="btn secondary" href="/today">Hoy</Link></div>
      </section>
    </main>
  );
}
