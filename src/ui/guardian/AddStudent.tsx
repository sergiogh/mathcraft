"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";
import { LinkBox } from "./reauth";

export function AddStudent() {
  const router = useRouter();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <section className="card grid" aria-labelledby="add-h">
      <h2 id="add-h" style={{ margin: 0 }}>Añadir un estudiante</h2>
      <form className="grid" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const form = e.currentTarget;
        setBusy(true); setError(null);
        try {
          const r = await apiFetch<{ link: string }>("/api/v1/guardian/profiles", { body: { email: String(f.get("email")), alias: String(f.get("alias")) } });
          setLink(r.link); form.reset(); router.refresh();
        } catch (err) { setError((err as ApiError).message); }
        finally { setBusy(false); }
      }}>
        <label htmlFor="s-alias">Nombre que se muestra en la app</label>
        <input id="s-alias" name="alias" required maxLength={24} autoComplete="off" />
        <label htmlFor="s-email">Correo de acceso (se usa como usuario; nunca se le escribe)</label>
        <input id="s-email" name="email" type="email" required autoComplete="off" />
        {error && <p className="error" role="alert">{error}</p>}
        <div><button className="btn" disabled={busy}>{busy ? "Creando…" : "Crear y obtener enlace"}</button></div>
      </form>
      {link && <LinkBox link={link} purpose="setup" />}
    </section>
  );
}
