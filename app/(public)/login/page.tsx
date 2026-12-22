"use client";
import { useState } from "react";
import Link from "next/link";
import { apiFetch, type ApiError } from "@/client/api";
import { Mascot } from "@/ui/brand/Mascot";

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const r = await apiFetch<{ role: string }>("/api/v1/auth/login", { body: { email: f.get("email"), password: f.get("password") } });
      window.location.assign(r.role === "guardian" ? "/guardian" : "/today");
    } catch (err) { setError((err as ApiError).message); setBusy(false); }
  }
  return (
    <main className="auth">
      <div className="auth-card card">
        <div className="row"><Mascot size={72} /><div><h1>MathQuest</h1><p className="muted" style={{ margin: 0 }}>Inicia sesión para continuar tu aventura.</p></div></div>
        <form onSubmit={submit}>
          <label>Correo electrónico<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
          <label>Contraseña<input name="password" type="password" autoComplete="current-password" required maxLength={200} /></label>
          <p role="alert" className="error" style={{ minHeight: "1.4em", margin: 0 }}>{error}</p>
          <button className="btn block" type="submit" disabled={busy}>{busy ? "Iniciando sesión…" : "Iniciar sesión"}</button>
        </form>
        <p className="muted">¿Aún no tienes cuenta? Pide un enlace de acceso a tu tutor. <Link href="/install">Instalar en iPad o iPhone</Link></p>
      </div>
    </main>
  );
}
