import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { SKILLS } from "@/curriculum/skills";
import { CHALLENGES } from "@/curriculum/challenges";

/** Apply pending db/migrations/NNN_*.sql in order (one transaction each, advisory-locked), then upsert the skill catalogue. */
export async function migrate(connectionString: string, dir = path.join(process.cwd(), "db/migrations")): Promise<string[]> {
  const c = new pg.Client({ connectionString });
  await c.connect();
  const applied: string[] = [];
  try {
    await c.query("SELECT pg_advisory_lock(727001)");
    await c.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await c.query<{ name: string }>("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
    const files = fs.readdirSync(dir).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
    for (const f of files) {
      if (done.has(f)) continue;
      await c.query("BEGIN");
      try {
        await c.query(fs.readFileSync(path.join(dir, f), "utf8"));
        await c.query("INSERT INTO schema_migrations(name) VALUES ($1)", [f]);
        await c.query("COMMIT");
        applied.push(f);
      } catch (e) {
        await c.query("ROLLBACK");
        throw new Error(`migration ${f} failed: ${(e as Error).message}`);
      }
    }
    for (const s of SKILLS) {
      await c.query(
        `INSERT INTO skills(id, unit_id, name, prerequisites, enabled_default, content_version, position) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET unit_id=$2, name=$3, prerequisites=$4, enabled_default=$5, content_version=$6, position=$7`,
        [s.id, s.unit, s.name, s.prerequisites, s.enabledDefault, s.contentVersion, s.order],
      );
    }
    for (const ch of CHALLENGES) {
      await c.query(
        `INSERT INTO challenge_definitions(id, version, type, scope_json, duration_seconds, scoring_version) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (id, version) DO NOTHING`, [ch.id, ch.version, ch.type, JSON.stringify({ scope: ch.scope, durations: ch.durations, name: ch.name }), ch.durations[0], ch.scoringVersion]);
    }
  } finally {
    await c.query("SELECT pg_advisory_unlock(727001)").catch(() => {});
    await c.end();
  }
  return applied;
}
