"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";
import { LinkBox, useReauth } from "@/ui/guardian/reauth";

type Group = {
  id: string; name: string;
  tutors: { userId: string; email: string; active: boolean; admin: boolean }[];
  students: { profileId: string; alias: string }[];
};
type Shown = { key: string; link: string; purpose: string };

export function AdminConsole({ groups, myGroupId }: { groups: Group[]; myGroupId: string }) {
  const router = useRouter();
  const { run, dialog } = useReauth();
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);

  async function go(key: string, fn: () => Promise<unknown>, link = false) {
    setBusy(key); setError(null); if (!link) setShown(null);
    try {
      const r = await run(fn) as { link?: string; purpose?: string };
      if (r?.link) setShown({ key, link: r.link, purpose: r.purpose ?? "setup" });
      router.refresh();
      return true;
    } catch (e) { if ((e as ApiError).error !== "cancelled") setError({ key, message: (e as ApiError).message }); return false; }
    finally { setBusy(null); }
  }
  const err = (key: string) => error?.key === key ? <p className="error" role="alert">{error.message}</p> : null;
  const link = (key: string) => shown?.key === key ? <LinkBox link={shown.link} purpose={shown.purpose} who="al tutor" /> : null;

  return (
    <div className="grid">
      {dialog}
      <section className="card grid" aria-labelledby="new-g">
        <h2 id="new-g" style={{ margin: 0 }}>Nuevo grupo</h2>
        <form className="grid" onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget, f = new FormData(form);
          const ok = await go("new", () => apiFetch("/api/v1/admin/groups", { body: { name: String(f.get("name")), tutorEmail: String(f.get("email")) } }), true);
          if (ok) form.reset();
        }}>
          <label htmlFor="g-name">Nombre del grupo</label>
          <input id="g-name" name="name" required maxLength={40} placeholder="Por ejemplo: 3º B" autoComplete="off" />
          <label htmlFor="g-email">Correo del tutor (será su usuario; nunca se le escribe)</label>
          <input id="g-email" name="email" type="email" required autoComplete="off" />
          {err("new")}
          <div><button className="btn" disabled={busy === "new"}>{busy === "new" ? "Creando…" : "Crear grupo y obtener enlace"}</button></div>
        </form>
        {link("new")}
      </section>

      {groups.map((g) => (
        <section key={g.id} className="card grid" aria-labelledby={`g-${g.id}`}>
          <div className="spread"><h2 id={`g-${g.id}`} style={{ margin: 0 }}>{g.name}</h2>{g.id === myGroupId && <span className="pill teal">Tu grupo</span>}</div>
          <form className="row" onSubmit={async (e) => {
            e.preventDefault();
            await go(`rename-${g.id}`, () => apiFetch(`/api/v1/admin/groups/${g.id}`, { method: "PATCH", body: { name: String(new FormData(e.currentTarget).get("name")) } }));
          }}>
            <label className="sr-only" htmlFor={`rn-${g.id}`}>Nuevo nombre para {g.name}</label>
            <input id={`rn-${g.id}`} name="name" required maxLength={40} defaultValue={g.name} style={{ flex: 1, minWidth: "10rem" }} />
            <button className="btn secondary sm" disabled={busy === `rename-${g.id}`}>Renombrar</button>
          </form>
          {err(`rename-${g.id}`)}

          <h3 style={{ margin: 0 }}>Tutores</h3>
          {g.tutors.length === 0 && <p className="muted small" style={{ margin: 0 }}>Sin tutor todavía.</p>}
          {g.tutors.map((t) => (
            <div key={t.userId} className="grid" style={{ gap: ".3rem" }}>
              <div className="spread"><span>{t.email}{t.admin ? " (admin)" : ""} <span className="muted small">· {t.active ? "activo" : "enlace sin usar"}</span></span>
                {!t.admin && <button className="btn ghost sm" disabled={!!busy} onClick={() => go(`link-${t.userId}`, () => apiFetch(`/api/v1/admin/tutors/${t.userId}/link`, { body: {} }))}>Nuevo enlace</button>}</div>
              {err(`link-${t.userId}`)}{link(`link-${t.userId}`)}
            </div>
          ))}
          <form className="row" onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await go(`tutor-${g.id}`, () => apiFetch(`/api/v1/admin/groups/${g.id}/tutors`, { body: { email: String(new FormData(form).get("email")) } }), true)) form.reset();
          }}>
            <label className="sr-only" htmlFor={`t-${g.id}`}>Correo de otro tutor para {g.name}</label>
            <input id={`t-${g.id}`} name="email" type="email" required placeholder="Correo de otro tutor" autoComplete="off" style={{ flex: 1, minWidth: "12rem" }} />
            <button className="btn secondary sm" disabled={busy === `tutor-${g.id}`}>Añadir tutor</button>
          </form>
          {err(`tutor-${g.id}`)}{link(`tutor-${g.id}`)}

          <h3 style={{ margin: 0 }}>Estudiantes ({g.students.length})</h3>
          {g.students.length === 0 && <p className="muted small" style={{ margin: 0 }}>Su tutor los añade desde su consola.</p>}
          {g.students.map((s) => (
            <form key={s.profileId} className="row" onSubmit={async (e) => {
              e.preventDefault();
              const to = String(new FormData(e.currentTarget).get("to"));
              if (to) await go(`move-${s.profileId}`, () => apiFetch(`/api/v1/admin/students/${s.profileId}/move`, { body: { groupId: to } }));
            }}>
              <span style={{ flex: 1, minWidth: "6rem" }}>{s.alias}</span>
              {groups.length > 1 && <>
                <label className="sr-only" htmlFor={`mv-${s.profileId}`}>Mover a {s.alias} a otro grupo</label>
                <select id={`mv-${s.profileId}`} name="to" defaultValue="">
                  <option value="" disabled>Mover a…</option>
                  {groups.filter((o) => o.id !== g.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
                <button className="btn ghost sm" disabled={!!busy}>Mover</button>
              </>}
              {err(`move-${s.profileId}`)}
            </form>
          ))}
        </section>
      ))}
    </div>
  );
}
