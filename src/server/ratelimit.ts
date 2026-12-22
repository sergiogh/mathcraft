import "server-only";
import { query } from "./db";
import { RateLimited } from "./http";

/** Fixed-window counter in Postgres. Throws RateLimited once count exceeds limit within the window. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<void> {
  const now = Date.now();
  const start = new Date(Math.floor(now / (windowSec * 1000)) * windowSec * 1000);
  const [row] = await query<{ count: number }>(
    `INSERT INTO rate_limits(key, window_start, count) VALUES ($1, $2, 1)
     ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1 RETURNING count`, [key, start]);
  if ((row?.count ?? 0) > limit) throw new RateLimited(Math.max(1, Math.ceil((start.getTime() + windowSec * 1000 - now) / 1000)));
}

export const LIMITS = {
  loginEmail: [10, 15 * 60],
  loginIp: [30, 15 * 60],
  setup: [20, 15 * 60],
  attempts: [120, 60],
  mutations: [300, 60],
} as const satisfies Record<string, readonly [number, number]>;
