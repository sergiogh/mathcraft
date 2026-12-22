"use client";
import { useEffect, useRef, useState } from "react";
import { apiFetch, type ApiError } from "@/client/api";
import { AVATAR_IDS } from "@/curriculum/avatars";
import { Avatar } from "@/ui/brand/Avatar";
import { Mascot } from "@/ui/brand/Mascot";

const AVATAR_NAME: Record<string, string> = { compass: "Brújula", lantern: "Linterna", kite: "Cometa", comet: "Estrella fugaz", fox: "Zorro", owl: "Búho", turtle: "Tortuga", whale: "Ballena", cactus: "Cactus", rocket: "Cohete", map: "Mapa", crystal: "Cristal" };

type Info = { email: string; role: "guardian" | "student"; purpose: "setup" | "reset" };

/** The token lives in the URL fragment, which browsers never send to the server or write to its logs. */
export default function SetupPage() {
  const tokenRef = useRef<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [avatar, setAvatar] = useState<string>(AVATAR_IDS[0]);

  useEffect(() => {
    // Read the token once: the effect may run twice (dev StrictMode) and the first run strips the hash.
    const t = tokenRef.current ?? (window.location.hash.slice(1) || null);
    history.replaceState(null, "", "/setup");
    tokenRef.current = t;
    const check = t ? apiFetch<Info>("/api/v1/auth/setup", { method: "PUT", body: { token: t } }) : Promise.reject({ message: "Este enlace está incompleto. Pide uno nuevo." });
    check.then(setInfo, (e: ApiError) => setError(e.message));
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) { setError("Las dos contraseñas no coinciden."); return; }
    setBusy(true); setError(null);
    try {
      const r = await apiFetch<{ role: string }>("/api/v1/auth/setup", { body: { token: tokenRef.current, password: f.get("password"), avatarId: info?.role === "student" && info.purpose === "setup" ? avatar : undefined } });
      window.location.assign(r.role === "guardian" ? "/guardian" : "/today");
    } catch (err) { setError((err as ApiError).message); setBusy(false); }
  }

  return (
    <main className="auth"><div className="auth-card card">
      <Mascot size={64} />
      <h1>{info?.purpose === "reset" ? "Elige una contraseña nueva" : "Te damos la bienvenida a MathQuest"}</h1>
      {info && (
        <form onSubmit={submit}>
          <p>Cuenta: <strong>{info.email}</strong></p>
          <label>Contraseña nueva (mínimo 8 caracteres)<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required /></label>
          <label>Repite la contraseña<input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required /></label>
          {info.role === "student" && info.purpose === "setup" && (
            <fieldset><legend>Elige un avatar</legend>
              <div className="avatar-grid" role="radiogroup" aria-label="Avatar">{AVATAR_IDS.map((a) => (
                <button type="button" key={a} role="radio" aria-checked={a === avatar} aria-label={AVATAR_NAME[a] ?? a} className="avatar-pick" onClick={() => setAvatar(a)}><Avatar id={a} size={56} /></button>
              ))}</div>
            </fieldset>
          )}
          {error && <p role="alert" className="error">{error}</p>}
          <button className="btn block" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar y empezar"}</button>
        </form>
      )}
      {!info && error && <p role="alert" className="error">{error}</p>}
      {!info && !error && <p>Comprobando tu enlace…</p>}
    </div></main>
  );
}
