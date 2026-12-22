"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";

export function AddNote({ profileId }: { profileId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="grid" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const text = String(new FormData(form).get("text") ?? "").trim();
      if (!text) return;
      try { await apiFetch(`/api/v1/guardian/profiles/${profileId}/notes`, { body: { text } }); form.reset(); setError(null); router.refresh(); }
      catch (err) { setError((err as ApiError).message); }
    }}>
      <label htmlFor="note">Nota privada (solo la ven los tutores)</label>
      <textarea id="note" name="text" rows={3} maxLength={2000} />
      {error && <p className="error" role="alert">{error}</p>}
      <div><button className="btn secondary sm">Guardar nota</button></div>
    </form>
  );
}
