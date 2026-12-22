"use client";
import { useCallback, useEffect, useRef } from "react";

/** Active milliseconds: counts only while the page is visible and not paused. */
export function useActiveTime(paused: boolean) {
  const acc = useRef(0);
  const since = useRef<number | null>(null);
  const pausedRef = useRef(paused);
  useEffect(() => {
    const tick = () => {
      const running = document.visibilityState === "visible" && !pausedRef.current;
      if (running && since.current === null) since.current = performance.now();
      if (!running && since.current !== null) { acc.current += performance.now() - since.current; since.current = null; }
    };
    pausedRef.current = paused;
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => document.removeEventListener("visibilitychange", tick);
  }, [paused]);
  /** Read and reset. */
  const take = useCallback(() => {
    const now = performance.now();
    const ms = acc.current + (since.current !== null ? now - since.current : 0);
    acc.current = 0;
    if (since.current !== null) since.current = now;
    return Math.min(3_600_000, Math.round(ms));
  }, []);
  return take;
}
