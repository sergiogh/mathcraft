"use client";
import { useRef, useState, type ReactNode } from "react";
import { apiFetch, type ApiError } from "@/client/api";

/**
 * Sensitive guardian actions need a password typed in the last 10 minutes.
 * `run(fn)` calls fn; on reauth_required it asks for the password once, then retries.
 */
export function useReauth(): { run: <T>(fn: () => Promise<T>) => Promise<T>; dialog: ReactNode } {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ resolve: () => void; reject: (e: unknown) => void } | null>(null);

  const ask = () => new Promise<void>((resolve, reject) => { pending.current = { resolve, reject }; setError(null); setOpen(true); });
  async function run<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn(); }
    catch (e) {
      if ((e as ApiError).error !== "reauth_required") throw e;
      await ask();
      return fn();
    }
  }
  const dialog = open ? (
    <div className="card grid" role="dialog" aria-labelledby="reauth-h">
      <h2 id="reauth-h" style={{ margin: 0, fontSize: "1.1rem" }}>Confirma que eres tú</h2>
      <form className="grid" onSubmit={async (e) => {
        e.preventDefault();
        const password = String(new FormData(e.currentTarget).get("password") ?? "");
        setBusy(true); setError(null);
        try { await apiFetch("/api/v1/auth/reauth", { body: { password } }); setOpen(false); pending.current?.resolve(); }
        catch (err) { setError((err as ApiError).message); }
        finally { setBusy(false); }
      }}>
        <label htmlFor="reauth-pw">Tu contraseña</label>
        <input id="reauth-pw" name="password" type="password" autoComplete="current-password" required autoFocus />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="btn" disabled={busy}>{busy ? "Comprobando…" : "Confirmar"}</button>
          <button type="button" className="btn secondary" onClick={() => { setOpen(false); pending.current?.reject({ error: "cancelled", message: "Cancelado." }); }}>Cancelar</button>
        </div>
      </form>
    </div>
  ) : null;
  return { run, dialog };
}

/** One-time setup link: shown once, copyable, with its expiry. */
export function LinkBox({ link, purpose, who = "al estudiante" }: { link: string; purpose: string; who?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="card grid" role="status">
      <strong>{purpose === "reset" ? "Enlace para restablecer la contraseña" : "Enlace de acceso"}</strong>
      <p className="small muted" style={{ margin: 0 }}>De un solo uso, válido durante 72 horas. Entrégaselo directamente {who}: no se vuelve a mostrar y no se envía ningún correo.</p>
      <div className="row nowrap">
        <input aria-label="Enlace de acceso" readOnly value={link} onFocus={(e) => e.currentTarget.select()} style={{ flex: 1, minWidth: 0 }} />
        <button type="button" className="btn secondary sm" onClick={async () => { await navigator.clipboard.writeText(link).catch(() => {}); setCopied(true); }}>{copied ? "Copiado" : "Copiar"}</button>
      </div>
    </div>
  );
}
