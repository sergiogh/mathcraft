"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiError } from "@/client/api";

/** Button that creates (or resumes) a session and opens it. */
export function StartSession({ body, label, className = "btn", busyLabel = "Abriendo…" }: { body: Record<string, unknown>; label: string; className?: string; busyLabel?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="start">
      <button className={className} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try {
          const s = await apiFetch<{ sessionId: string; mode: string }>("/api/v1/sessions", { body });
          router.push(s.mode === "exam" ? `/exams/${s.sessionId}` : `/session/${s.sessionId}`);
        } catch (e) { setError((e as ApiError).message); setBusy(false); }
      }}>{busy ? busyLabel : label}</button>
      {error && <span role="alert" className="error small">{error}</span>}
    </span>
  );
}
