/** Structured server logging. Never logs answers, inputs, passwords, tokens, cookies or emails. */
const SENSITIVE = /pass|token|secret|cookie|authorization|answer|input|hash|email|solution|seed|params|note|text/i;
const TOKENISH = [/(setup#)[A-Za-z0-9_-]{16,}/g, /(mq_session=)[^;\s"]+/g, /(Bearer\s+)[A-Za-z0-9._-]+/gi];

export function redact(v: unknown, depth = 0): unknown {
  if (depth > 6) return "[deep]";
  if (typeof v === "string") return TOKENISH.reduce((s, re) => s.replace(re, "$1[redacted]"), v).slice(0, 500);
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => redact(x, depth + 1));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SENSITIVE.test(k) ? "[redacted]" : redact(x, depth + 1)]));
  return v;
}

export function log(level: "info" | "warn" | "error", event: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), ...(redact(fields) as Record<string, unknown>) });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}
