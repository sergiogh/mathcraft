"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/client/api";
import { readPrefs, writePrefs, type Prefs } from "@/client/prefs";
import { logout, LOGOUT_FAILED } from "@/client/logout";

type Settings = { sandbox?: boolean; sharingOptIn: boolean; timerPref: "off" | "calm" | "visible"; sessionMinutes: number };

export default function ProfilePage() {
  const [prefs, setPrefs] = useState<Prefs>({});
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => { queueMicrotask(() => setPrefs(readPrefs())); apiFetch<Settings>("/api/v1/me/settings").then(setS, () => {}); }, []);
  const set = (p: Prefs) => { const n = { ...prefs, ...p }; setPrefs(n); writePrefs(n); };
  const save = async (patch: Partial<Settings>) => setS(await apiFetch<Settings>("/api/v1/me/settings", { method: "PATCH", body: patch }));

  return (
    <main className="page grid">
      <h1>Perfil</h1>
      <section className="card grid" aria-labelledby="disp">
        <h2 id="disp" style={{ margin: 0 }}>Pantalla</h2>
        <fieldset><legend className="muted">Tamaño del texto</legend>
          <div className="row" role="radiogroup" aria-label="Tamaño del texto">{(["s", "m", "l", "xl"] as const).map((t) => (
            <button key={t} role="radio" aria-checked={(prefs.text ?? "m") === t} className={`btn ${(prefs.text ?? "m") === t ? "" : "secondary"}`} onClick={() => set({ text: t })}>{t.toUpperCase()}</button>
          ))}</div>
        </fieldset>
        <label className="row" style={{ display: "flex" }}><input type="checkbox" checked={prefs.motion === "reduce"} onChange={(e) => set({ motion: e.target.checked ? "reduce" : "full" })} /> Reducir movimiento</label>
        <label className="row" style={{ display: "flex" }}><input type="checkbox" checked={prefs.sound ?? false} onChange={(e) => set({ sound: e.target.checked })} /> Sonidos</label>
        <label className="row" style={{ display: "flex" }}><input type="checkbox" checked={prefs.keypad ?? true} onChange={(e) => set({ keypad: e.target.checked })} /> Teclado en pantalla</label>
      </section>
      {s && (
        <section className="card grid" aria-labelledby="train">
          <h2 id="train" style={{ margin: 0 }}>Entrenamiento</h2>
          <label>Temporizador
            <select value={s.timerPref} onChange={(e) => save({ timerPref: e.target.value as Settings["timerPref"] })}>
              <option value="off">Oculto</option><option value="calm">Discreto (solo en sprints)</option><option value="visible">Siempre visible</option>
            </select>
          </label>
          {!s.sandbox && <label className="row" style={{ display: "flex" }}><input type="checkbox" checked={s.sharingOptIn} onChange={(e) => save({ sharingOptIn: e.target.checked })} /> Mostrar mis puntuaciones de sprint en la clasificación del grupo</label>}
        </section>
      )}
      <button className="btn secondary" onClick={async () => { if (!(await logout())) alert(LOGOUT_FAILED); }}>Cerrar sesión</button>
    </main>
  );
}
