import "server-only";
import pg from "pg";

// numeric/date columns come back as strings; keep dates as 'YYYY-MM-DD' text, never shifted by the server zone.
pg.types.setTypeParser(1082, (v) => v);

let _pool: pg.Pool | null = null;

export function pool(): pg.Pool {
  if (!_pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    _pool = new pg.Pool({ connectionString, max: Number(process.env.PG_POOL_MAX ?? 5), idleTimeoutMillis: 10_000 });
  }
  return _pool;
}

export type Queryable = Pick<pg.PoolClient, "query">;

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = [], c: Queryable = pool()): Promise<T[]> {
  return (await c.query<T>(sql, params)).rows;
}

export async function closePool(): Promise<void> {
  if (_pool) await _pool.end();
  _pool = null;
}
