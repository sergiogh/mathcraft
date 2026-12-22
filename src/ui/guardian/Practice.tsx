"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";

const ensureSandbox = () => apiFetch<{ profileId: string }>("/api/v1/guardian/sandbox", { method: "POST" });

/** Open the guardian's private practice space (created on first use). */
export function PracticeLink() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn ghost sm" disabled={busy} onClick={async () => {
      setBusy(true);
      try { await ensureSandbox(); router.push("/today"); } catch { setBusy(false); }
    }}>Practicar</button>
  );
}

/** Take a paper yourself, in the private practice space. */
export function PracticePaper({ paperId, label = "Hacerlo tú" }: { paperId: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="start">
      <button className="btn secondary sm" disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try {
          await ensureSandbox();
          const s = await apiFetch<{ sessionId: string }>("/api/v1/sessions", { body: { mode: "exam", scope: { blueprintId: paperId }, timed: true } });
          router.push(`/exams/${s.sessionId}`);
        } catch (e) { setError((e as ApiError).message); setBusy(false); }
      }}>{busy ? "Abriendo…" : label}</button>
      {error && <span role="alert" className="error small">{error}</span>}
    </span>
  );
}

/** Soft delete of a paper or question, with a confirm. */
export function ArchiveButton({ url, item, after }: { url: string; item: string; after?: string }) {
  const router = useRouter();
  return (
    <button className="btn ghost sm" onClick={async () => {
      if (!confirm(`¿Eliminar ${item}? Los exámenes terminados conservan sus resultados.`)) return;
      await apiFetch(url, { method: "DELETE" }).catch(() => {});
      if (after) router.push(after); else router.refresh();
    }}>Eliminar</button>
  );
}
