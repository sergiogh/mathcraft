"use client";
import { useEffect } from "react";

/** Registers the service worker (static shell only) and remembers which user owns local data. */
export function SwRegister({ userId }: { userId: string }) {
  useEffect(() => {
    try { localStorage.setItem("mq_user", userId); } catch {}
    if ("serviceWorker" in navigator && (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "1")) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, [userId]);
  return null;
}
