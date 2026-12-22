"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { ExercisePublic, PublicPart } from "@/engine/types";
import { apiFetch, type ApiError } from "@/client/api";
import { useActiveTime } from "@/client/activeTime";
import { openOutbox, flush, type Outbox } from "@/client/outbox";
import { readPrefs } from "@/client/prefs";
import { AnswerField } from "@/ui/inputs/AnswerField";
import { partsOf } from "./parts";
import { Keypad, applyKey, type KeypadKey } from "@/ui/inputs/Keypad";
import { MAIN, isEmpty, type AnswerState, type PartValue } from "@/ui/inputs/types";
import { Prompt } from "./Prompt";
import { Feedback, LessonPanel, SolutionSteps, type AttemptResult } from "./Feedback";
import { Summary, type SummaryData } from "./Summary";


type HintRung = { label: string; text: string };
const fetchHint = (sessionId: string, itemId: string, hintIndex: number) =>
  apiFetch<{ hint: string; label: string; next: NextHint }>(`/api/v1/sessions/${sessionId}/hint`, { body: { itemId, hintIndex } });
/** Cost of the next rung, as the server reports it; null when the ladder is exhausted. */
type NextHint = { xpCost: number; losesMastery: boolean } | null;
export type ItemView = { itemId: string; position: number; section: string; state: string; attemptsUsed: number; hintsOpened?: number; exercise: ExercisePublic };
export type SessionView = { sessionId: string; mode: string; state: string; progress: { completed: number; target: number }; item: ItemView | null; deadlineAt?: string };
type FullResult = AttemptResult & { sessionProgress?: SessionView["progress"]; nextItem?: ItemView | null; score?: { correct: number; wrong: number } };

const SECTION: Record<string, string> = {
  quick: "Cálculo rápido", warmup: "Calentamiento", workshop: "Taller", application: "Problema real", review: "Repaso", exam_part: "Simulacro", practice: "Práctica",
  diagnostic: "Diagnóstico", retry: "Laboratorio de errores", remediation: "Prueba otro parecido", sprint: "Sprint",
};
const TEXTY = new Set(["number", "fraction", "qr", "factorization", "expression"]);


export function Player({ initial, userId, timerPref }: { initial: SessionView; userId: string; timerPref: string }) {
  const [view, setView] = useState(initial);
  const [answer, setAnswer] = useState<AnswerState>({});
  const [result, setResult] = useState<FullResult | null>(null);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hints, setHints] = useState<HintRung[]>([]);
  const [nextHint, setNextHint] = useState<NextHint>({ xpCost: 0, losesMastery: false });
  const [paused, setPaused] = useState(initial.state === "paused");
  const hintBusy = useRef(false);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [active, setActive] = useState<{ part: string; sub?: "quotient" | "remainder" } | null>(null);
  const [physical, setPhysical] = useState(false);
  const [keypadPref, setKeypadPref] = useState(true);
  const [touchish, setTouchish] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [itemStart, setItemStart] = useState(() => Date.now());
  const [sprintScore, setSprintScore] = useState({ correct: 0, wrong: 0 });
  const takeMs = useActiveTime(paused || !!result);
  const keyRef = useRef<string | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const [retrying, setRetrying] = useState(false);
  const boxRef = useRef<Outbox | null>(null);
  const item = view.item;
  const sprint = view.mode === "sprint";
  const parts = useMemo(() => (item ? partsOf(item.exercise) : []), [item]);
  const hasText = parts.some((p) => TEXTY.has(p.interaction));

  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse), (max-width: 820px)");
    const upd = () => setTouchish(mq.matches);
    queueMicrotask(() => { setKeypadPref(readPrefs().keypad ?? true); upd(); });
    mq.addEventListener("change", upd);
    return () => mq.removeEventListener("change", upd);
  }, []);
  useEffect(() => {
    let alive = true;
    openOutbox(userId).then(async (b) => { if (!alive) return; boxRef.current = b; await flush(b).catch(() => {}); }, () => {});
    const onKey = (e: KeyboardEvent) => { if (/^[0-9,./-]$/.test(e.key) && (e.target as HTMLElement)?.tagName === "INPUT") setPhysical(true); };
    window.addEventListener("keydown", onKey);
    return () => { alive = false; window.removeEventListener("keydown", onKey); };
  }, [userId]);
  useEffect(() => {
    if (!sprint && timerPref !== "visible") return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [sprint, timerPref]);

  const finish = useCallback(async () => {
    setBusy(true);
    try { setSummary(await apiFetch<SummaryData>(`/api/v1/sessions/${view.sessionId}/finish`, { method: "POST", body: {} })); }
    catch (e) { setError((e as ApiError).message ?? "No se ha podido terminar. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }, [view.sessionId]);

  const remaining = sprint && view.deadlineAt ? Math.max(0, Math.ceil((Date.parse(view.deadlineAt) - now) / 1000)) : null;
  useEffect(() => { if (remaining === 0 && !summary && !busy) queueMicrotask(() => { void finish(); }); }, [remaining, summary, busy, finish]);

  const goNext = useCallback((next: ItemView | null | undefined, progress?: SessionView["progress"]) => {
    keyRef.current = null;
    setItemStart(Date.now());
    setResult(null); setAnswer({}); setHints([]); setNextHint({ xpCost: 0, losesMastery: false }); setError(null); setPending(false);
    setView((v) => ({ ...v, item: next ?? null, progress: progress ?? v.progress }));
    if (!next) void finish();
  }, [finish]);

  // after a reload the server remembers the opened rungs: replay them (free, idempotent) so text and costs match
  const restoreId = view.item && view.item.state === "pending" && (view.item.hintsOpened ?? 0) > 0 ? view.item.itemId : null;
  const restoreN = view.item?.hintsOpened ?? 0;
  useEffect(() => {
    if (!restoreId) return;
    let live = true;
    hintBusy.current = true;
    (async () => {
      const got: HintRung[] = [];
      let next: NextHint = null;
      for (let i = 0; i < restoreN; i++) { const r = await fetchHint(view.sessionId, restoreId, i); got.push({ label: r.label, text: r.hint }); next = r.next; }
      if (live) { setHints(got); setNextHint(next); }
    })().catch(() => {}).finally(() => { hintBusy.current = false; });
    return () => { live = false; };
  }, [restoreId, restoreN, view.sessionId]);

  const send = useCallback(async (body: Record<string, unknown>, key: string) => {
    const box = boxRef.current;
    await box?.put({ key, url: `/api/v1/sessions/${view.sessionId}/attempts`, body, createdAt: Date.now() }).catch(() => {});
    try {
      const r = await apiFetch<FullResult>(`/api/v1/sessions/${view.sessionId}/attempts`, { body });
      await box?.remove(key).catch(() => {});
      return r;
    } catch (e) {
      const err = e as ApiError;
      if (err && typeof err.status === "number") { await box?.remove(key).catch(() => {}); throw err; }
      throw { offline: true };
    }
  }, [view.sessionId]);

  const submit = useCallback(async (retry = false) => {
    // Only an accepted answer locks the question; a format message or a stale reply must not.
    if (!item || busy || (result?.accepted && !retry)) return;
    const filled = parts.filter((p) => !isEmpty(answer[p.id]));
    if (filled.length === 0) { setError("Escribe primero una respuesta."); return; }
    const input = item.exercise.interaction === "steps" ? { parts: Object.fromEntries(filled.map((p) => [p.id, answer[p.id]!])) } : answer[MAIN]!;
    keyRef.current ??= crypto.randomUUID();
    const body = { itemId: item.itemId, idempotencyKey: keyRef.current, answer: input, activeMs: takeMs(), ...(retry ? { retry: true } : {}) };
    setBusy(true); setError(null);
    try {
      const r = await send(body, keyRef.current);
      if (!r.accepted && r.reason === "invalid") { keyRef.current = null; setResult(r); return; }
      if (!r.accepted && r.reason === "already_answered") {
        // Answered on another device: catch up with the session instead of freezing here.
        goNext(r.nextItem, r.sessionProgress); return;
      }
      if (sprint) {
        if (r.score) setSprintScore(r.score);
        if (r.accepted) { goNext(r.nextItem, r.sessionProgress); return; }
        if (r.reason === "expired") { void finish(); return; }
      }
      setResult(r);
      if (r.sessionProgress) setView((v) => ({ ...v, progress: r.sessionProgress! }));
    } catch (e) {
      if ((e as { offline?: boolean }).offline) {
        setPending(true);
        const k = keyRef.current!;
        const retrySend = async () => {
          window.removeEventListener("online", retrySend);
          try { const r = await send(body, k); setPending(false); setResult(r); } catch { setPending(true); window.addEventListener("online", retrySend); }
        };
        window.addEventListener("online", retrySend);
      } else setError((e as ApiError).message);
    } finally { setBusy(false); }
  }, [item, busy, result, parts, answer, takeMs, send, sprint, goNext, finish]);

  const tryAgain = () => { keyRef.current = null; setResult(null); setAnswer({}); };
  const retrySubmit = () => void submit(true);

  async function hint() {
    if (!item || hintBusy.current) return;
    hintBusy.current = true;
    try {
      const r = await fetchHint(view.sessionId, item.itemId, hints.length);
      setHints((h) => [...h, { label: r.label, text: r.hint }]); setNextHint(r.next);
    } catch (e) { setError((e as ApiError).message); }
    finally { hintBusy.current = false; }
  }
  async function togglePause() {
    const r = await apiFetch<SessionView>(`/api/v1/sessions/${view.sessionId}/${paused ? "resume" : "pause"}`, { body: {} }).catch(() => null);
    if (r) setPaused(r.state === "paused");
  }
  async function skip() {
    if (!item) return;
    const r = await apiFetch<{ nextItem: ItemView | null; sessionProgress: SessionView["progress"] }>(`/api/v1/sessions/${view.sessionId}/skip`, { body: { itemId: item.itemId } }).catch((e: ApiError) => { setError(e.message); return null; });
    if (r) goNext(r.nextItem, r.sessionProgress);
  }

  function onKeypad(k: KeypadKey) {
    if (k === "✓") { void (result?.retryAvailable && retrying ? retrySubmit() : submit()); return; }
    const target = active ?? { part: parts.find((p) => TEXTY.has(p.interaction))?.id ?? MAIN };
    const part = parts.find((p) => p.id === target.part);
    if (!part) return;
    setAnswer((a) => {
      const cur = a[part.id];
      let next: PartValue;
      if (part.interaction === "qr") {
        const v = cur && "quotient" in cur ? cur : { quotient: "", remainder: "" };
        const sub = target.sub ?? "quotient";
        next = { ...v, [sub]: applyKey(v[sub], k) };
      } else next = { text: applyKey(cur && "text" in cur ? cur.text : "", k) };
      return { ...a, [part.id]: next };
    });
  }
  // Move focus to "Next" without scrolling, so feedback never shifts what the learner is looking at.
  useEffect(() => { if (result?.accepted) nextRef.current?.focus({ preventScroll: true }); }, [result]);

  if (summary) return <Summary data={summary} mode={view.mode} />;
  if (!item) {
    return (
      <main className="page grid">
        <h1>No quedan más preguntas</h1>
        <button className="btn" onClick={() => void finish()} disabled={busy}>Ver mi resumen</button>
        {error && <p className="error" role="alert">{error}</p>}
      </main>
    );
  }

  const pct = view.progress.target ? Math.min(100, Math.round((view.progress.completed / view.progress.target) * 100)) : 0;
  const locked = Boolean(result?.accepted) || pending || paused;
  const showKeypad = keypadPref && touchish && hasText && !physical && !locked;
  const answered = result?.accepted;

  return (
    <main className="page player" aria-labelledby="q-title">
      <div className="player-top">
        <div className="spread">
          <span className="pill">{SECTION[item.section] ?? "Pregunta"}</span>
          {sprint ? <span className="pill coral" role="timer" aria-live="off">{remaining}s · {sprintScore.correct}✓ {sprintScore.wrong}✗</span>
            : timerPref === "visible" && item.section !== "remediation" ? <span className="pill" role="timer" aria-live="off">{Math.max(0, Math.floor((now - itemStart) / 1000))}s</span> : null}
          <div className="row">
            {!sprint && <button className="btn ghost sm" onClick={() => void togglePause()}>{paused ? "Reanudar" : "Pausar"}</button>}
            <Link className="btn ghost sm" href="/today">Salir</Link>
          </div>
        </div>
        {!sprint && <div className="bar" role="progressbar" aria-label="Progreso de la sesión" aria-valuemin={0} aria-valuemax={view.progress.target} aria-valuenow={view.progress.completed}><span style={{ width: `${pct}%` }} /></div>}
      </div>

      {paused ? (
        <div className="card grid"><h2 id="q-title">En pausa</h2><p>Respira un momento. Tu progreso está guardado.</p><button className="btn" onClick={() => void togglePause()}>Reanudar</button></div>
      ) : (
        <div className="player-cols">
          <section className="player-main card" aria-labelledby="q-title">
            <h2 id="q-title" className="sr-only">Pregunta {view.progress.completed + 1}</h2>
            <Prompt ex={item.exercise} />
            <form className="answer grid" onSubmit={(e) => { e.preventDefault(); void (retrying ? retrySubmit() : submit()); }}>
              {parts.map((p, i) => (
                <div key={`${item.itemId}-${p.id}`}>
                  <AnswerField id={`a-${p.id}`} label={p.label} interaction={p.interaction} choices={p.choices} items={p.items} unit={p.unit}
                    value={answer[p.id]} disabled={locked} autoFocus={i === 0 && !showKeypad}
                    onChange={(v) => { setAnswer((a) => ({ ...a, [p.id]: v })); if (result && !result.accepted) setResult(null); }} onFocus={(sub) => setActive({ part: p.id, sub })}
                    onEnter={() => void (retrying ? retrySubmit() : submit())} />
                  {result?.parts?.[p.id] && <span className={`step-mark ${result.parts[p.id]!.correct ? "ok" : "no"}`}>{result.parts[p.id]!.correct ? "✓ bien" : "✗ revisa"}</span>}
                </div>
              ))}
              {!answered && <button className="btn block" type="submit" disabled={busy || pending}>{busy ? "Comprobando…" : "Comprobar"}</button>}
            </form>
            {showKeypad && <Keypad onKey={onKeypad} disabled={busy} />}
            <div className="fb-region" aria-live="polite" aria-atomic="true">
              <Feedback r={result} pending={pending} />
              {error && <p className="error" role="alert">{error}</p>}
            </div>
            {answered && (
              <div className="row">
                {result.retryAvailable && <button className="btn secondary" onClick={() => { setRetrying(true); tryAgain(); }}>Inténtalo de nuevo</button>}
                <button className="btn" ref={nextRef} onClick={() => { setRetrying(false); goNext(result.nextItem, result.sessionProgress); }}>
                  {result.nextItem?.section === "remediation" ? "Prueba otro parecido" : result.nextItem ? "Siguiente" : "Terminar"}
                </button>
                {result.offerEasier && <span className="muted">La siguiente será un poco más fácil.</span>}
              </div>
            )}
            {result?.lesson && <LessonPanel lesson={result.lesson} />}
            {result?.solutionSteps && <SolutionSteps steps={result.solutionSteps} />}
            {!answered && !sprint && view.mode !== "diagnostic" && item.exercise.hintCount > 0 && (
              <div className="hints">
                {hints.map((h, i) => <p key={i} className="hint"><strong>{h.label}:</strong> {h.text}</p>)}
                {nextHint && nextHint.losesMastery && <p className="muted">Con este paso, la pregunta cuenta como práctica: sin crédito de dominio.</p>}
                {nextHint && hints.length < item.exercise.hintCount && (
                  <button className="btn ghost sm" onClick={() => void hint()}>
                    {hints.length === 0 ? "Pista (gratis)" : `Siguiente paso (−${nextHint.xpCost} XP)`}
                  </button>
                )}
              </div>
            )}
            {!answered && !sprint && view.mode !== "diagnostic" && <button className="btn ghost sm" onClick={() => void skip()}>Saltar</button>}
          </section>
          <aside className="player-side card" aria-label="Espacio de trabajo">
            <label htmlFor="scratch">Borrador</label>
            <textarea id="scratch" key={item.itemId} rows={10} placeholder="Haz tus cuentas aquí. Nadie más lo ve." />
          </aside>
        </div>
      )}
    </main>
  );
}
