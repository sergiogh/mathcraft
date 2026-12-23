"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";
import { LinkBox, useReauth } from "./reauth";

type S = { sessionMinutes: number; shortMinutes: number; timerPref: string; enabledUnits: string[]; timezone: string; rankingEnabled: boolean; retentionMonths: number };
type Unit = { id: string; name: string };

export function ProfileSettings({ profileId, initial, units }: { profileId: string; initial: S; units: Unit[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form className="card grid" aria-labelledby="ps-h" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const body = {
        sessionMinutes: Number(f.get("sessionMinutes")), shortMinutes: Number(f.get("shortMinutes")), timerPref: String(f.get("timerPref")),
        enabledUnits: f.getAll("units").map(String), timezone: String(f.get("timezone")).trim(),
        rankingEnabled: f.get("ranking") === "on", retentionMonths: Number(f.get("retention")),
      };
      try { await apiFetch(`/api/v1/guardian/profiles/${profileId}/settings`, { method: "PATCH", body }); setMsg({ ok: true, text: "Guardado." }); router.refresh(); }
      catch (err) { setMsg({ ok: false, text: (err as ApiError).message }); }
    }}>
      <h2 id="ps-h" style={{ margin: 0 }}>Ajustes de práctica</h2>
      <label htmlFor="sm">Duración de la misión diaria</label>
      <select id="sm" name="sessionMinutes" defaultValue={initial.sessionMinutes}>{[10, 15, 20, 25, 30].map((m) => <option key={m} value={m}>{m} minutos</option>)}</select>
      <label htmlFor="shm">Duración de la misión corta (minutos)</label>
      <input id="shm" name="shortMinutes" type="number" min={5} max={15} defaultValue={initial.shortMinutes} />
      <label htmlFor="tp">Cronómetro</label>
      <select id="tp" name="timerPref" defaultValue={initial.timerPref}><option value="off">Desactivado</option><option value="calm">Tranquilo (sin cuenta atrás)</option><option value="visible">Visible</option></select>
      <fieldset className="grid" style={{ gap: ".3rem" }}><legend>Islas activadas</legend>
        {units.map((u) => <label key={u.id} className="row nowrap"><input type="checkbox" name="units" value={u.id} defaultChecked={initial.enabledUnits.length === 0 || initial.enabledUnits.includes(u.id)} /> {u.name}</label>)}
      </fieldset>
      <label htmlFor="tz">Zona horaria (para rachas y días)</label>
      <input id="tz" name="timezone" defaultValue={initial.timezone} />
      <h3 style={{ marginBottom: 0 }}>Familia</h3>
      <label className="row nowrap"><input type="checkbox" name="ranking" defaultChecked={initial.rankingEnabled} /> Clasificación familiar (solo participan quienes la activan; hacen falta 2 o más)</label>
      <label htmlFor="ret">Conservar las respuestas detalladas durante (meses)</label>
      <input id="ret" name="retention" type="number" min={1} max={60} defaultValue={initial.retentionMonths} />
      {msg && <p className={msg.ok ? "small" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      <div><button className="btn">Guardar ajustes</button></div>
    </form>
  );
}

async function download(url: string) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw { status: res.status, error: d.error ?? "error", message: d.message ?? "No se ha podido exportar." } satisfies ApiError;
  }
  const name = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "export";
  const href = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function DataActions({ profileId, alias }: { profileId: string; alias: string }) {
  const router = useRouter();
  const { run, dialog } = useReauth();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [link, setLink] = useState<{ link: string; purpose: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    try { await run(fn); setMsg({ ok: true, text: done }); }
    catch (e) { const err = e as ApiError; if (err.error !== "cancelled") setMsg({ ok: false, text: err.message }); }
  };
  const base = `/api/v1/guardian/profiles/${profileId}`;
  return (
    <section className="card grid" aria-labelledby="da-h">
      <h2 id="da-h" style={{ margin: 0 }}>Cuenta y datos</h2>
      {dialog}
      <div className="row">
        <button className="btn secondary sm" onClick={() => void act(() => download(`${base}/export?format=csv`), "CSV descargado.")}>Exportar CSV</button>
        <button className="btn secondary sm" onClick={() => void act(() => download(`${base}/export?format=json`), "JSON descargado.")}>Exportar JSON</button>
        <button className="btn secondary sm" onClick={() => void act(async () => setLink(await apiFetch<{ link: string; purpose: string }>(`${base}/invite`, { body: {} })), "Enlace nuevo creado.")}>Nuevo enlace de acceso o restablecimiento</button>
        <button className="btn secondary sm" onClick={() => void act(() => apiFetch(`${base}/signout`, { body: {} }), "Sesión cerrada en todos los dispositivos.")}>Cerrar sesión en todos los dispositivos</button>
        <button className="btn secondary sm" onClick={() => void act(() => apiFetch(`${base}/reset-diagnostic`, { body: {} }), "Se volverá a ofrecer el diagnóstico.")}>Repetir diagnóstico</button>
      </div>
      {link && <LinkBox link={link.link} purpose={link.purpose} />}
      {msg && <p className={msg.ok ? "small" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}

      <details className="danger" open={deleting} onToggle={(e) => setDeleting(e.currentTarget.open)}>
        <summary>Eliminar a {alias} y todos sus datos</summary>
        <form className="grid" onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            await apiFetch("/api/v1/auth/reauth", { body: { password: String(f.get("password") ?? "") } });
            await apiFetch(base, { method: "DELETE", body: { confirmAlias: String(f.get("alias") ?? "") } });
            router.push("/guardian"); router.refresh();
          } catch (err) { setMsg({ ok: false, text: (err as ApiError).message }); }
        }}>
          <p className="small" style={{ margin: 0 }}>Esto elimina la cuenta, todas las respuestas, exámenes y notas. No se puede deshacer. Exporta antes si quieres una copia.</p>
          <label htmlFor="del-alias">Escribe <strong>{alias}</strong> para confirmar</label>
          <input id="del-alias" name="alias" autoComplete="off" required />
          <label htmlFor="del-pw">Tu contraseña</label>
          <input id="del-pw" name="password" type="password" autoComplete="current-password" required />
          <div><button className="btn danger-btn">Eliminar definitivamente</button></div>
        </form>
      </details>
    </section>
  );
}
