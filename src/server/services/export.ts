import "server-only";
import type { Queryable } from "../db";
import type { Actor } from "../auth";
import { audit } from "../audit";

const COLUMNS = ["enviada_en", "fecha_local", "habilidad", "familia", "nivel", "correcta", "independiente", "pistas", "etiquetas_de_error", "tiempo_activo_ms", "enunciado"] as const;

/** CSV cell: quoted, and neutralised against spreadsheet formula injection. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function exportProfile(c: Queryable, actor: Actor, profileId: string, format: "csv" | "json") {
  const rows = (await c.query(
    `SELECT a.submitted_at, s.local_date::text local_date, e.primary_skill_id skill_id, e.family_key family, e.difficulty level, a.is_correct correct, a.independent,
            a.hint_count hints, a.error_tags, a.active_ms, e.public_json->>'prompt' prompt, a.input_json, s.mode
     FROM attempts a JOIN session_items si ON si.id = a.session_item_id JOIN exercises e ON e.id = si.exercise_id JOIN sessions s ON s.id = si.session_id
     WHERE a.profile_id = $1 ORDER BY a.submitted_at`, [profileId])).rows;
  await audit(c, actor, `export.${format}`, profileId);
  if (format === "csv") {
    const lines = [COLUMNS.join(",")];
    for (const r of rows) lines.push([r.submitted_at.toISOString(), r.local_date, r.skill_id, r.family, r.level, r.correct, r.independent, r.hints, (r.error_tags as string[]).join("|"), r.active_ms, r.prompt].map(csvCell).join(","));
    return { contentType: "text/csv; charset=utf-8", body: lines.join("\r\n") + "\r\n", filename: "mathquest-export.csv" };
  }
  const profile = (await c.query("SELECT alias, avatar_id, timezone, created_at FROM profiles WHERE id = $1", [profileId])).rows[0];
  const skills = (await c.query("SELECT skill_id, active_level, mastery_cached, status, due_at FROM skill_state WHERE profile_id = $1", [profileId])).rows;
  const exams = (await c.query("SELECT blueprint_id, attempt_index, raw_points, max_points, rubric_json, graded_at FROM exam_results WHERE profile_id = $1", [profileId])).rows;
  const days = (await c.query("SELECT local_date::text, completed_missions, xp, active_ms FROM daily_activity WHERE profile_id = $1 ORDER BY local_date", [profileId])).rows;
  return { contentType: "application/json; charset=utf-8", body: JSON.stringify({ exportedAt: new Date().toISOString(), profile, skills, exams, days, attempts: rows }, null, 1), filename: "mathquest-export.json" };
}

/** Daily retention: purge exercise and attempt detail older than each family's setting; aggregates stay. */
export async function runRetention(c: Queryable) {
  const ex = await c.query(
    `DELETE FROM exercises e USING profiles p, families f WHERE e.profile_id = p.id AND p.family_id = f.id
       AND e.created_at < now() - make_interval(months => f.retention_months)
       AND NOT EXISTS (SELECT 1 FROM session_items si JOIN sessions s ON s.id = si.session_id WHERE si.exercise_id = e.id AND s.state IN ('new','in_progress','paused'))`);
  const at = await c.query(
    `DELETE FROM attempts a USING profiles p, families f WHERE a.profile_id = p.id AND p.family_id = f.id AND a.submitted_at < now() - make_interval(months => f.retention_months)`);
  await c.query("DELETE FROM auth_sessions WHERE expires_at < now()");
  await c.query("DELETE FROM setup_tokens WHERE expires_at < now() - interval '30 days'");
  await c.query("DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'");
  return { exercisesDeleted: ex.rowCount ?? 0, attemptsDeleted: at.rowCount ?? 0 };
}
