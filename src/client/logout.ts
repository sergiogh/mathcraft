"use client";
import { apiFetch } from "./api";

/**
 * Sign out. Only after the server confirms (and expires the cookie) do we wipe local data and leave.
 * Returns false when the server could not be reached: the caller must tell the user they are still signed in.
 */
export async function logout(): Promise<boolean> {
  try {
    await apiFetch("/api/v1/auth/logout", { method: "POST", body: {} });
  } catch {
    // Fail closed: only a 2xx (the server answers 200 even when no session exists) counts as signed out.
    return false;
  }
  try {
    const { clearAllOutboxes } = await import("./outbox");
    await clearAllOutboxes();
  } catch {}
  try { localStorage.removeItem("mq_user"); } catch {}
  // Full reload on purpose: drops every in-memory trace of the previous user.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
  return true;
}

export const LOGOUT_FAILED = "No se ha podido cerrar la sesión ahora. Sigues con la sesión iniciada en este dispositivo. Comprueba la conexión e inténtalo de nuevo.";
