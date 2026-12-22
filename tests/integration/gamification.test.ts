import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import * as Sessions from "@app/api/v1/sessions/route";
import * as Finish from "@app/api/v1/sessions/[id]/finish/route";
import * as Challenges from "@app/api/v1/challenges/route";
import * as Leaderboard from "@app/api/v1/leaderboard/route";
import * as Settings from "@app/api/v1/me/settings/route";
import { CHALLENGE_BY_ID } from "@/curriculum/challenges";
import { call, resetData } from "./helpers";
import { addStudent, family } from "./factory";
import { attempt, rightAnswer, start, wrongAnswer } from "./play";

beforeEach(resetData);
afterAll(closePool);

const finish = (cookie: string, id: string) => call(Finish.POST, "POST", "/x", { cookie, params: { id } });

async function unlockTables(cookie: string) {
  for (let k = 0; k < 2; k++) {
    const s = await start(cookie, { mode: "practice", scope: { skillIds: ["NAT.tables"] } });
    let item = s.item;
    for (let i = 0; i < 5; i++) item = (await attempt(cookie, s.sessionId, { itemId: item.itemId, answer: await rightAnswer(item.itemId) })).body.nextItem;
    await finish(cookie, s.sessionId);
  }
}

describe("sprints", () => {
  it("sprint slips are not learning evidence: no misconception, no 'with help' count, no early-exit record", async () => {
    const f = await family();
    await unlockTables(f.studentCookie);
    const { loadEvidence } = await import("@/server/services/model");
    const before = (await loadEvidence((await import("@/server/db")).pool(), f.profileId)).length;
    const s = await start(f.studentCookie, { mode: "sprint", scope: { challengeId: "tables" }, duration: 60 });
    let item = s.item;
    for (let i = 0; i < 6; i++) item = (await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: i < 4 ? await rightAnswer(item.itemId) : await wrongAnswer(item.itemId), activeMs: 1500 })).body.nextItem;
    expect((await loadEvidence((await import("@/server/db")).pool(), f.profileId)).length).toBe(before);
    const Report = await import("@app/api/v1/guardian/profiles/[id]/report/route");
    const r = await call(Report.GET, "GET", "/x", { cookie: f.guardianCookie, params: { id: f.profileId } });
    expect(r.body.counts.assisted).toBe(0);
  });

  it("AC-08: a sprint abandoned before its time is up sets no record", async () => {
    const f = await family();
    await unlockTables(f.studentCookie);
    const s = await start(f.studentCookie, { mode: "sprint", scope: { challengeId: "tables" }, duration: 60 });
    let item = s.item;
    for (let i = 0; i < 8; i++) item = (await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: await rightAnswer(item.itemId), activeMs: 1500 })).body.nextItem;
    const a = await finish(f.studentCookie, s.sessionId);
    expect(a.body).toMatchObject({ correct: 8, validRecord: false, newRecord: false });
    expect(await query("SELECT * FROM personal_bests")).toEqual([]);
  });

  it("locked until the skill is practised", async () => {
    const f = await family();
    const r = await call(Sessions.POST, "POST", "/api/v1/sessions", { cookie: f.studentCookie, body: { mode: "sprint", scope: { challengeId: "tables" }, duration: 60 } });
    expect(r.body.error).toBe("sprint_locked");
    await unlockTables(f.studentCookie);
    const ch = await call(Challenges.GET, "GET", "/api/v1/challenges", { cookie: f.studentCookie });
    expect(ch.body.challenges.find((c: { id: string }) => c.id === "tables").unlocked).toBe(true);
  });

  it("AC-09: 18 right + 2 wrong → 16 points, 90%; late answers refused; XP once", async () => {
    const f = await family();
    await unlockTables(f.studentCookie);
    const s = await start(f.studentCookie, { mode: "sprint", scope: { challengeId: "tables" }, duration: 60 });
    expect(Date.parse(s.deadlineAt) - Date.now()).toBeGreaterThan(55_000);
    const again = await call(Sessions.POST, "POST", "/api/v1/sessions", { cookie: f.studentCookie, body: { mode: "sprint", scope: { challengeId: "tables" }, duration: 60 } });
    expect(again.status).toBe(409);
    const skip = await call((await import("@app/api/v1/sessions/[id]/skip/route")).POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId }, body: { itemId: s.item.itemId } });
    expect(skip.body.error).toBe("not_skippable");
    let item = s.item;
    for (let i = 0; i < 20; i++) {
      const r = await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: i < 18 ? await rightAnswer(item.itemId) : await wrongAnswer(item.itemId), activeMs: 2000 });
      expect(r.body.accepted).toBe(true);
      item = r.body.nextItem;
    }
    await query("UPDATE sessions SET deadline_at = now() - interval '3 seconds' WHERE id = $1", [s.sessionId]);
    const late = await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: await rightAnswer(item.itemId) });
    expect(late.body).toMatchObject({ accepted: false, reason: "expired" });
    const a = await finish(f.studentCookie, s.sessionId), b = await finish(f.studentCookie, s.sessionId);
    expect(a.body).toMatchObject({ correct: 18, wrong: 2, score: 16, accuracy: 0.9, validRecord: true, newRecord: true, xp: 32 });
    expect(b.body).toEqual(a.body);
    expect((await query("SELECT * FROM xp_events WHERE event_type = 'sprint'")).length).toBe(1);
    expect((await query("SELECT score FROM personal_bests"))[0]).toMatchObject({ score: 16 });
    expect((await query("SELECT * FROM xp_events WHERE event_type = 'answer' AND source_id IN (SELECT id::text FROM session_items WHERE session_id = $1)", [s.sessionId])).length).toBe(0);
  });
});

async function sprintResult(profileId: string, o: { correct: number; wrong: number; date: string; at: string; duration?: number; version?: number }) {
  await query(
    `INSERT INTO sessions(profile_id, mode, state, local_date, timezone_snapshot, config_json, challenge_id, challenge_version, completed_at)
     VALUES ($1, 'sprint', 'completed', $2, 'Europe/Madrid', $3, 'tables', $4, $5)`,
    [profileId, o.date, { duration: o.duration ?? 60, result: { correct: o.correct, wrong: o.wrong, valid: true } }, o.version ?? CHALLENGE_BY_ID.get("tables")!.version, o.at]);
}

describe("leaderboard", () => {
  it("AC-14: private family board with opt-in, version/duration filter, Monday weeks, stable ties", async () => {
    const f = await family();
    const b = await addStudent(f.familyId, "b@example.test", "Bruno");
    const c = await addStudent(f.familyId, "c@example.test", "Cleo");
    const other = await family("other");
    const lb = (cookie: string, week = "2026-12-16") =>
      call(Leaderboard.GET, "GET", `/api/v1/leaderboard?scope=family&challengeId=tables&duration=60&week=${week}`, { cookie });

    expect((await lb(f.studentCookie)).body).toMatchObject({ visible: false, reason: "too_few" });
    for (const ck of [f.studentCookie, b.studentCookie]) await call(Settings.PATCH, "PATCH", "/api/v1/me/settings", { cookie: ck, body: { sharingOptIn: true } });
    await query("UPDATE profile_settings SET sharing_opt_in = true WHERE profile_id = $1", [other.profileId]);

    // week of Mon 2026-12-14 .. Sun 2026-12-20
    await sprintResult(f.profileId, { correct: 20, wrong: 2, date: "2026-12-15", at: "2026-12-15T10:00:00Z" });
    await sprintResult(b.profileId, { correct: 20, wrong: 2, date: "2026-12-15", at: "2026-12-15T11:00:00Z" });
    await sprintResult(b.profileId, { correct: 30, wrong: 0, date: "2026-12-13", at: "2026-12-13T10:00:00Z" }); // previous Sunday
    await sprintResult(b.profileId, { correct: 40, wrong: 0, date: "2026-12-15", at: "2026-12-15T12:00:00Z", duration: 90 });
    await sprintResult(b.profileId, { correct: 40, wrong: 0, date: "2026-12-15", at: "2026-12-15T12:00:00Z", version: 1 });
    await sprintResult(c.profileId, { correct: 50, wrong: 0, date: "2026-12-15", at: "2026-12-15T12:00:00Z" }); // hidden
    await sprintResult(other.profileId, { correct: 60, wrong: 0, date: "2026-12-15", at: "2026-12-15T12:00:00Z" }); // other family

    const r = await lb(f.studentCookie);
    expect(r.body.visible).toBe(true);
    expect(r.body.week).toBe("2026-12-14");
    expect(r.body.rows.map((x: { alias: string; score: number }) => [x.alias, x.score])).toEqual([[expect.stringMatching(/^Kid/), 18], ["Bruno", 18]]);
    expect(r.body.rows[0].me).toBe(true);
    expect(JSON.stringify(r.body)).not.toContain("Cleo");
    expect(JSON.stringify(r.body)).not.toMatch(/profile_?[iI]d|email/);
    expect((await lb(c.studentCookie)).body).toMatchObject({ visible: false, reason: "not_opted_in" });
    expect((await lb(f.guardianCookie)).body.visible).toBe(true);
    await query("UPDATE families SET ranking_enabled = false WHERE id = $1", [f.familyId]);
    expect((await lb(f.studentCookie)).body).toMatchObject({ visible: false, reason: "disabled" });
  });

  it("self board: weekly, monthly, all-time", async () => {
    const f = await family();
    await sprintResult(f.profileId, { correct: 10, wrong: 0, date: "2026-11-02", at: "2026-11-02T10:00:00Z" });
    await sprintResult(f.profileId, { correct: 8, wrong: 1, date: "2026-12-15", at: "2026-12-15T10:00:00Z" });
    const r = await call(Leaderboard.GET, "GET", "/api/v1/leaderboard?scope=self&week=2026-12-15", { cookie: f.studentCookie });
    expect(r.body).toMatchObject({ weekly: { score: 7 }, monthly: { score: 7 }, allTime: { score: 10 } });
  });
});
