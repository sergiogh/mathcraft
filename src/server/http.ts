import "server-only";
import { z, ZodError } from "zod";
import { log } from "./log";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public headers: Record<string, string> = {}) { super(message); }
}
export class BadRequest extends HttpError { constructor(m = "Petición no válida.", code = "bad_request") { super(400, code, m); } }
export class Unauthorized extends HttpError { constructor(m = "Inicia sesión.", code = "unauthorized") { super(401, code, m); } }
export class Forbidden extends HttpError { constructor(m = "No tienes acceso a esto.", code = "forbidden") { super(403, code, m); } }
export class NotFound extends HttpError { constructor(m = "No encontrado.") { super(404, "not_found", m); } }
export class Conflict extends HttpError { constructor(m = "Conflicto.", code = "conflict") { super(409, code, m); } }
export class Gone extends HttpError { constructor(m = "Ya no está disponible.") { super(410, "gone", m); } }
export class RateLimited extends HttpError { constructor(retryAfter: number) { super(429, "rate_limited", "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.", { "Retry-After": String(retryAfter) }); } }

export const MAX_BODY_BYTES = 32 * 1024;

export type Ctx = {
  params: Record<string, string>;
  /** Parse and validate the JSON body (≤ 32 KB). */
  body<S extends z.ZodType>(schema: S): Promise<z.infer<S>>;
  /** Extra headers for the response (e.g. Set-Cookie). */
  headers: Headers;
  status?: number;
};

type RouteCtx = { params: Promise<Record<string, string | string[]>> };
export type RouteHandler = (req: Request, ctx: RouteCtx) => Promise<Response>;

/** Allowed origins: the configured APP_URL plus the origin the request was addressed to. */
export function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const allowed = new Set<string>();
  if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).origin);
  if (host) { allowed.add(`https://${host}`); if (process.env.NODE_ENV !== "production") allowed.add(`http://${host}`); }
  return allowed.has(origin);
}

const tooLarge = () => new HttpError(413, "too_large", "Request too large.");

/** Read the body as a stream and stop as soon as it exceeds max bytes. */
async function readCapped(req: Request, max: number): Promise<string> {
  if (Number(req.headers.get("content-length") ?? 0) > max) throw tooLarge();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel().catch(() => {}); throw tooLarge(); }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  return new TextDecoder().decode(buf);
}

const pending = new WeakMap<Request, string[]>();
/** Queue a Set-Cookie for the response of this request (used by sliding session refresh). */
export function queueCookie(req: Request, cookie: string) { pending.set(req, [...(pending.get(req) ?? []), cookie]); }

export function json(data: unknown, status = 200, headers: Headers = new Headers()): Response {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}

/** Route wrapper: CSRF origin check on mutations, bounded JSON body, error mapping. Never logs bodies. */
export function api<T>(handler: (req: Request, ctx: Ctx) => Promise<T>): RouteHandler {
  return async (req, rctx) => {
    const headers = new Headers();
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !originAllowed(req)) throw new Forbidden("Petición de otro sitio rechazada.", "bad_origin");
      const raw = rctx?.params ? await rctx.params : {};
      const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v.join("/") : v]));
      const ctx: Ctx = {
        params, headers,
        async body(schema) {
          const text = await readCapped(req, MAX_BODY_BYTES);
          let data: unknown;
          try { data = text ? JSON.parse(text) : {}; } catch { throw new BadRequest("JSON mal formado."); }
          // Unknown top-level keys are a forged-field attempt, not noise: reject them everywhere.
          return (schema instanceof z.ZodObject ? schema.strict() : schema).parse(data) as z.infer<typeof schema>;
        },
      };
      const out = await handler(req, ctx);
      for (const c of pending.get(req) ?? []) headers.append("set-cookie", c);
      if (out instanceof Response) { for (const [k, v] of headers) out.headers.append(k, v); return out; }
      return json(out ?? { ok: true }, ctx.status ?? 200, headers);
    } catch (e) {
      if (e instanceof ZodError) return json({ error: "bad_request", message: "Petición no válida.", issues: e.issues.map((i) => ({ path: i.path.join("."), code: i.code })) }, 400);
      if (e instanceof HttpError) {
        const h = new Headers(e.headers);
        for (const c of pending.get(req) ?? []) h.append("set-cookie", c);
        return json({ error: e.code, message: e.message }, e.status, h);
      }
      // Driver messages can quote row values (e.g. a duplicate email), so they are only logged outside production.
      log("error", "api_error", { method: req.method, route: new URL(req.url).pathname, name: (e as Error)?.name, code: (e as { code?: string })?.code ?? "", detail: process.env.NODE_ENV === "production" ? "" : (e as Error)?.message });
      const h = new Headers();
      for (const c of pending.get(req) ?? []) h.append("set-cookie", c);
      return json({ error: "server_error", message: "Algo ha salido mal. Inténtalo de nuevo." }, 500, h);
    }
  };
}

/** Client IP as set by the Vercel edge (which overwrites client-supplied forwarding headers). Only a secondary limit key: per-account limits do not depend on it. */
export const clientIp = (req: Request) =>
  (req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown").slice(0, 64);
