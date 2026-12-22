"use client";
export type ApiError = { status: number; error: string; message: string };

/** JSON fetch to our own API; throws ApiError with the server's user-facing message. */
export async function apiFetch<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: "same-origin",
    signal: init.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, error: data.error ?? "error", message: data.message ?? "Algo ha salido mal." } satisfies ApiError;
  return data as T;
}
