import { query } from "@/server/db";

export const PROFILE_TABLES = [
  "profile_settings", "skill_state", "sessions", "exercises", "session_items", "attempts", "hint_events", "xp_events", "daily_activity",
  "personal_bests", "badges", "assignments", "exam_results", "exam_answers", "guardian_notes", "diagnostic_baselines", "profile_focus", "races",
] as const;

/** Wipe all family data between tests (catalogue rows stay). */
export async function resetData(): Promise<void> {
  await query("TRUNCATE families, rate_limits CASCADE");
}

export const ORIGIN = "http://localhost:3000";
type ReqOpts = { body?: unknown; cookie?: string | null; origin?: string | null; ip?: string };

export function mkReq(method: string, path: string, o: ReqOpts = {}): Request {
  const h = new Headers({ host: "localhost:3000", "x-forwarded-for": o.ip ?? "10.0.0.1" });
  if (o.origin !== null) h.set("origin", o.origin ?? ORIGIN);
  if (o.cookie) h.set("cookie", `mq_session=${o.cookie}`);
  if (o.body !== undefined) h.set("content-type", "application/json");
  return new Request(`${ORIGIN}${path}`, { method, headers: h, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
}

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
export async function call(h: Handler, method: string, path: string, o: ReqOpts & { params?: Record<string, string> } = {}) {
  const res = await h(mkReq(method, path, o), { params: Promise.resolve(o.params ?? {}) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers, cookie: res.headers.get("set-cookie") };
}

export const tokenFromCookie = (c: string | null) => c?.match(/mq_session=([^;]*)/)?.[1] ?? null;
export const tokenFromLink = (l: string) => l.split("#")[1]!;
