"use client";
export type Prefs = { text?: "s" | "m" | "l" | "xl"; motion?: "reduce" | "full"; sound?: boolean; keypad?: boolean };

export function readPrefs(): Prefs {
  try { return JSON.parse(localStorage.getItem("mq_prefs") ?? "{}"); } catch { return {}; }
}
export function writePrefs(p: Prefs) {
  try { localStorage.setItem("mq_prefs", JSON.stringify(p)); } catch {}
  const d = document.documentElement;
  if (p.text && p.text !== "m") d.dataset.text = p.text; else delete d.dataset.text;
  if (p.motion === "reduce") d.dataset.motion = "reduce"; else delete d.dataset.motion;
}
