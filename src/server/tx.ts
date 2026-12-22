import "server-only";
import type { PoolClient } from "pg";
import { pool } from "./db";

const RETRYABLE = new Set(["40001", "40P01"]);

/** Run fn in a SERIALIZABLE transaction, retrying up to 3 times on serialization failure or deadlock. */
export async function withTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const c = await pool().connect();
    try {
      await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
      const out = await fn(c);
      await c.query("COMMIT");
      return out;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      const code = (e as { code?: string }).code;
      if (attempt < 3 && code && RETRYABLE.has(code)) {
        await new Promise((r) => setTimeout(r, 10 * attempt + Math.floor(Math.random() * 20)));
        continue;
      }
      throw e;
    } finally {
      c.release();
    }
  }
}
