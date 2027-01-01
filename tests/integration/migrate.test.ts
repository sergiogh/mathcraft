import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { migrate } from "@/server/migrate";
import { closePool, query } from "@/server/db";
import { withTx } from "@/server/tx";
import { SKILLS } from "@/curriculum/skills";
import { PROFILE_TABLES, resetData } from "./helpers";

const url = process.env.DATABASE_URL!;

async function seedFamilyGraph() {
  const [f] = await query<{ id: string }>("INSERT INTO families DEFAULT VALUES RETURNING id");
  const [p] = await query<{ id: string }>("INSERT INTO profiles(family_id, alias) VALUES ($1, 'Explorer') RETURNING id", [f!.id]);
  const [g] = await query<{ id: string }>("INSERT INTO users(email, role, family_id) VALUES ('g@example.test', 'guardian', $1) RETURNING id", [f!.id]);
  await query("INSERT INTO users(email, role, family_id, profile_id) VALUES ('s@example.test', 'student', $1, $2)", [f!.id, p!.id]);
  const pid = p!.id;
  await query("INSERT INTO profile_settings(profile_id) VALUES ($1)", [pid]);
  await query("INSERT INTO skill_state(profile_id, skill_id) VALUES ($1, 'DEC.add')", [pid]);
  const [s] = await query<{ id: string }>("INSERT INTO sessions(profile_id, mode, local_date, timezone_snapshot) VALUES ($1, 'exam', '2026-12-18', 'Europe/Madrid') RETURNING id", [pid]);
  const [e] = await query<{ id: string }>(
    `INSERT INTO exercises(profile_id, family_key, template_key, template_id, content_version, seed, fingerprint, public_json, private_json, primary_skill_id, difficulty)
     VALUES ($1, 'DEC.add', 'DEC.add:1', 'x', 1, 's', 'fp', '{}', '{}', 'DEC.add', 1) RETURNING id`, [pid]);
  const [i] = await query<{ id: string }>("INSERT INTO session_items(session_id, exercise_id, position) VALUES ($1, $2, 0) RETURNING id", [s!.id, e!.id]);
  await query("INSERT INTO attempts(profile_id, session_item_id, attempt_no, idempotency_key, input_json, is_correct, independent, grading_version) VALUES ($1, $2, 1, 'key-00000001', '{}', true, true, 1)", [pid, i!.id]);
  await query("INSERT INTO hint_events(session_item_id, sequence) VALUES ($1, 1)", [i!.id]);
  await query("INSERT INTO xp_events(profile_id, event_type, source_id, points, local_date) VALUES ($1, 'attempt', 'a', 10, '2026-12-18')", [pid]);
  await query("INSERT INTO daily_activity(profile_id, local_date) VALUES ($1, '2026-12-18')", [pid]);
  await query("INSERT INTO personal_bests(profile_id, challenge_id, challenge_version, duration, score, correct_count, wrong_count) VALUES ($1, 'c', 1, 60, 5, 5, 0)", [pid]);
  await query("INSERT INTO badges(profile_id, badge_code) VALUES ($1, 'first')", [pid]);
  await query("INSERT INTO assignments(guardian_id, profile_id, scope_json) VALUES ($1, $2, '{}')", [g!.id, pid]);
  await query("INSERT INTO exam_results(session_id, raw_points, max_points, rubric_json, status, version) VALUES ($1, '10', '10', '{}', 'graded', 1)", [s!.id]);
  await query("INSERT INTO exam_answers(session_item_id, part_id, revision, input_json) VALUES ($1, 'main', 1, '{}')", [i!.id]);
  await query("INSERT INTO guardian_notes(profile_id, guardian_id, text) VALUES ($1, $2, 'ok')", [pid, g!.id]);
  await query("INSERT INTO diagnostic_baselines(profile_id, session_id) VALUES ($1, $2)", [pid, s!.id]);
  await query("INSERT INTO profile_focus(profile_id, skill_id) VALUES ($1, 'FRA.add')", [pid]);
  await query("INSERT INTO audit_events(family_id, action) VALUES ($1, 'test')", [f!.id]);
  const [q] = await query<{ id: string }>("INSERT INTO profiles(family_id, alias) VALUES ($1, 'Rival') RETURNING id", [f!.id]);
  await query("INSERT INTO races(family_id, challenger_id, opponent_id) VALUES ($1, $2, $3)", [f!.id, pid, q!.id]);
  return f!.id;
}

describe("migrations", () => {
  beforeEach(resetData);
  afterAll(closePool);

  it("is idempotent and syncs the skill catalogue", async () => {
    expect(await migrate(url)).toEqual([]);
    expect(await migrate(url)).toEqual([]);
    const [{ n }] = (await query<{ n: string }>("SELECT count(*) n FROM skills")) as [{ n: string }];
    expect(Number(n)).toBe(SKILLS.length);
    const tables = (await query<{ t: string }>("SELECT tablename t FROM pg_tables WHERE schemaname='public'")).map((r) => r.t);
    for (const t of [...PROFILE_TABLES, "families", "profiles", "users", "auth_sessions", "setup_tokens", "rate_limits", "skills", "challenge_definitions", "audit_events", "schema_migrations"]) expect(tables).toContain(t);
  });

  it("deleting a family cascades to every family- and profile-owned table", async () => {
    const fid = await seedFamilyGraph();
    for (const t of PROFILE_TABLES) expect(Number((await query<{ n: string }>(`SELECT count(*) n FROM ${t}`))[0]!.n), t).toBeGreaterThan(0);
    await query("DELETE FROM families WHERE id = $1", [fid]);
    for (const t of [...PROFILE_TABLES, "profiles", "users", "audit_events"]) expect(Number((await query<{ n: string }>(`SELECT count(*) n FROM ${t}`))[0]!.n), t).toBe(0);
  });

  it("forbids two open sprints for one profile and a student without a profile", async () => {
    const [f] = await query<{ id: string }>("INSERT INTO families DEFAULT VALUES RETURNING id");
    const [p] = await query<{ id: string }>("INSERT INTO profiles(family_id, alias) VALUES ($1, 'A') RETURNING id", [f!.id]);
    const ins = () => query("INSERT INTO sessions(profile_id, mode, local_date, timezone_snapshot) VALUES ($1, 'sprint', '2026-12-18', 'UTC')", [p!.id]);
    await ins();
    await expect(ins()).rejects.toMatchObject({ code: "23505" });
    await expect(query("INSERT INTO users(email, role, family_id) VALUES ('x@example.test', 'student', $1)", [f!.id])).rejects.toMatchObject({ code: "23514" });
  });

  it("withTx commits, rolls back on error", async () => {
    await withTx((c) => c.query("INSERT INTO families DEFAULT VALUES"));
    await expect(withTx(async (c) => { await c.query("INSERT INTO families DEFAULT VALUES"); throw new Error("boom"); })).rejects.toThrow("boom");
    expect(Number((await query<{ n: string }>("SELECT count(*) n FROM families"))[0]!.n)).toBe(1);
  });
});
