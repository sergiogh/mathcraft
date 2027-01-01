"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";
import { Avatar } from "@/ui/brand/Avatar";
import { leadLine, resultLabel, timeLeft } from "./race-text";

type Who = { profileId: string; alias: string; avatarId: string };
export type RacesView = {
  group: string; eligible: boolean; reason: "sandbox" | "ranking_off" | "sharing_off" | null;
  mates: (Who & { busy: boolean })[];
  incoming: { id: string; opponent: Who; expiresAt: string }[];
  outgoing: { id: string; opponent: Who; expiresAt: string }[];
  active: { id: string; opponent: Who; endsAt: string; myXp: number; theirXp: number }[];
  recent: { id: string; state: string; opponent: Who; givenByMe: boolean; myXp: number | null; theirXp: number | null; result: "won" | "lost" | "draw" | null; resolvedAt: string | null; fresh: boolean }[];
  toquesLeft: number; stats: { wins: number; finished: number }; badges: { code: string; name: string; description: string }[];
};

const CLOSED: Record<string, string> = { declined: "No aceptó", expired: "Caducó sin respuesta", cancelled: "Cancelada" };

export function RaceBoard({ view }: { view: RacesView }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const live = view.active.length > 0 || view.outgoing.length > 0 || view.incoming.length > 0;
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => router.refresh(), 30_000);
    return () => clearInterval(t);
  }, [live, router]);

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key); setError(null); setSent(null);
    try { await fn(); if (done) setSent(done); router.refresh(); }
    catch (e) { setError((e as ApiError).message); }
    finally { setBusy(null); }
  }
  const act = (id: string, action: "accept" | "decline" | "cancel") => run(id + action, () => apiFetch(`/api/v1/races/${id}`, { body: { action } }));

  if (!view.eligible) {
    return (
      <section className="card grid" aria-labelledby="races-h">
        <h2 id="races-h" style={{ margin: 0 }}>Carreras de puntos</h2>
        {view.reason === "sharing_off" ? (
          <>
            <p style={{ margin: 0 }}>Para echar carreras con tu grupo, tu nombre y tus puntos tienen que verse en la clasificación.</p>
            <div><button className="btn teal" disabled={busy === "share"} onClick={() => run("share", () => apiFetch("/api/v1/me/settings", { method: "PATCH", body: { sharingOptIn: true } }))}>Compartir mis puntuaciones</button></div>
            <p className="muted small" style={{ margin: 0 }}>Puedes dejar de compartir cuando quieras desde tu perfil.</p>
          </>
        ) : (
          <p className="muted" style={{ margin: 0 }}>{view.reason === "sandbox" ? "La práctica del tutor no participa en carreras." : "Tu tutor ha desactivado la clasificación y las carreras en este grupo."}</p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    );
  }

  return (
    <div className="grid">
      {error && <p className="error" role="alert">{error}</p>}
      {sent && <p className="pill teal" role="status" style={{ justifySelf: "start" }}>{sent}</p>}

      {view.incoming.map((t) => (
        <section key={t.id} className="card grid toque-card" aria-label={`Toque de ${t.opponent.alias}`}>
          <div className="row nowrap"><span className="toque-hand" aria-hidden="true" style={{ fontSize: "2rem" }}>👋</span>
            <div><strong>¡{t.opponent.alias} te ha dado un toque!</strong><br />
              <span className="muted small">Carrera de 24 h: gana quien sume más XP practicando. Caduca en {timeLeft(t.expiresAt)}.</span></div></div>
          <div className="row">
            <button className="btn" disabled={!!busy} onClick={() => act(t.id, "accept")}>¡Acepto la carrera!</button>
            <button className="btn ghost" disabled={!!busy} onClick={() => act(t.id, "decline")}>Ahora no</button>
          </div>
        </section>
      ))}

      {view.active.map((r) => {
        const top = Math.max(r.myXp, r.theirXp, 10);
        return (
          <section key={r.id} className="card grid" aria-label={`Carrera contra ${r.opponent.alias}`}>
            <div className="spread"><strong>Carrera contra {r.opponent.alias}</strong><span className="pill">Quedan {timeLeft(r.endsAt)}</span></div>
            <div className="race-lane"><span>Tú</span>
              <div className="bar" role="progressbar" aria-label="Tus XP en la carrera" aria-valuemin={0} aria-valuemax={top} aria-valuenow={r.myXp}><span style={{ width: `${(r.myXp / top) * 100}%` }} /></div>
              <span className="xp">{r.myXp} XP</span></div>
            <div className="race-lane"><span>{r.opponent.alias}</span>
              <div className="bar rival" role="progressbar" aria-label={`XP de ${r.opponent.alias} en la carrera`} aria-valuemin={0} aria-valuemax={top} aria-valuenow={r.theirXp}><span style={{ width: `${(r.theirXp / top) * 100}%` }} /></div>
              <span className="xp">{r.theirXp} XP</span></div>
            <p style={{ margin: 0 }}>{leadLine(r.myXp, r.theirXp, r.opponent.alias)}</p>
            <div><Link className="btn teal" href="/today">A practicar</Link></div>
          </section>
        );
      })}

      {view.outgoing.length > 0 && (
        <section className="card grid" aria-labelledby="out-h">
          <h2 id="out-h" style={{ margin: 0 }}>Toques enviados</h2>
          {view.outgoing.map((t) => (
            <div key={t.id} className="spread"><span>Esperando a <strong>{t.opponent.alias}</strong> <span className="muted small">· caduca en {timeLeft(t.expiresAt)}</span></span>
              <button className="btn ghost sm" disabled={!!busy} onClick={() => act(t.id, "cancel")}>Cancelar</button></div>
          ))}
        </section>
      )}

      <section className="card grid" aria-labelledby="mates-h">
        <div className="spread"><h2 id="mates-h" style={{ margin: 0 }}>Reta a alguien</h2><span className="pill teal">{view.toquesLeft} {view.toquesLeft === 1 ? "toque" : "toques"} hoy</span></div>
        <p className="muted small" style={{ margin: 0 }}>Dale un toque a alguien de tu grupo. Si acepta, empieza una carrera de 24 h: gana quien sume más XP practicando. Premio: +10 XP.</p>
        {view.mates.length === 0 ? <p className="muted" style={{ margin: 0 }}>Todavía nadie más de tu grupo comparte sus puntuaciones.</p> : view.mates.map((m) => (
          <div key={m.profileId} className="mate">
            <Avatar id={m.avatarId} size={36} /><span>{m.alias}</span>
            {m.busy ? <span className="pill">En carrera</span> : (
              <button className="btn secondary sm" disabled={!!busy || view.toquesLeft === 0} aria-label={`Dar un toque a ${m.alias}`}
                onClick={() => run("t" + m.profileId, () => apiFetch("/api/v1/races", { body: { opponentId: m.profileId } }), `Toque enviado a ${m.alias}`)}>Dar un toque</button>
            )}
          </div>
        ))}
      </section>

      <section className="card grid" aria-labelledby="hist-h">
        <div className="spread"><h2 id="hist-h" style={{ margin: 0 }}>Tus carreras</h2><span className="muted small">{view.stats.wins} {view.stats.wins === 1 ? "victoria" : "victorias"} · {view.stats.finished} terminadas</span></div>
        {view.badges.length > 0 && <div className="row">{view.badges.map((b) => <span key={b.code} className="pill" title={b.description}>★ {b.name}</span>)}</div>}
        {view.recent.length === 0 ? <p className="muted small" style={{ margin: 0 }}>Aquí verás cómo acaban tus carreras.</p> : (
          <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>{view.recent.map((r) => (
            <li key={r.id}>{r.result ? <><strong>{resultLabel(r.result, r.myXp)}</strong> contra {r.opponent.alias} · {r.myXp}–{r.theirXp}</> : <>{r.givenByMe ? `Toque a ${r.opponent.alias}` : `Toque de ${r.opponent.alias}`}: {CLOSED[r.state] ?? r.state}</>}</li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}
