import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, pool, query } from "@/server/db";
import { createSession } from "@/server/auth";
import { Q } from "@/math/rational";
import * as Hint from "@app/api/v1/sessions/[id]/hint/route";
import * as Skip from "@app/api/v1/sessions/[id]/skip/route";
import * as Pause from "@app/api/v1/sessions/[id]/pause/route";
import * as Finish from "@app/api/v1/sessions/[id]/finish/route";
import * as Review from "@app/api/v1/sessions/[id]/review/route";
import { call, resetData } from "./helpers";
import { family } from "./factory";
import { attempt, get, privateOf, rightAnswer, start, wrongAnswer } from "./play";

beforeEach(resetData);
afterAll(closePool);

const xpTotal = async (profileId: string) => Number((await query<{ n: string }>("SELECT COALESCE(sum(points),0) n FROM xp_events WHERE profile_id = $1", [profileId]))[0]!.n);

describe("sessions", () => {
  it("AC-02: progress survives a device change", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "mission", missionMode: "normal", minutes: 20 });
    expect(s.progress.target).toBeGreaterThanOrEqual(16);
    let item = s.item;
    for (let i = 0; i < 5; i++) {
      const r = await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: await rightAnswer(item.itemId) });
      expect(r.body).toMatchObject({ accepted: true, correct: true });
      item = r.body.nextItem;
    }
    const xp = await xpTotal(f.profileId);
    expect(xp).toBeGreaterThan(0);
    const [u] = await query<{ id: string }>("SELECT id FROM users WHERE profile_id = $1", [f.profileId]);
    const otherDevice = await createSession(pool(), u!.id, "iPad");
    const resumed = await start(otherDevice, { mode: "mission" });
    expect(resumed.sessionId).toBe(s.sessionId);
    expect(resumed.item.itemId).toBe(item.itemId);
    expect(resumed.progress.completed).toBe(5);
    expect(await xpTotal(f.profileId)).toBe(xp);
  });

  it("AC-03: idempotent submissions", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
    const key = randomUUID();
    const answer = await rightAnswer(s.item.itemId);
    const bodies = [];
    for (let i = 0; i < 3; i++) bodies.push((await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer, idempotencyKey: key })).body);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
    expect((await query("SELECT * FROM attempts")).length).toBe(1);
    expect((await query("SELECT * FROM xp_events")).length).toBe(1);
    const again = await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer });
    expect(again.body).toMatchObject({ accepted: false, reason: "already_answered" });
    expect((await query("SELECT * FROM attempts")).length).toBe(1);
  });

  it("AC-06: misconception → lesson, isomorphic remediation, guided answers earn no mastery", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["FRA.add"] } });
    const ex = await privateOf(s.item.itemId);
    const sig = ex.errorSignatures.find((e) => e.tag === "CON_FRAC_ADD_DEN")!;
    expect(sig).toBeTruthy();
    const r = await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: { text: Q.fromJSON(sig.candidate as never).toString() } });
    expect(r.body).toMatchObject({ accepted: true, correct: false, retryAvailable: true });
    expect(r.body.lesson.tag).toBe("CON_FRAC_ADD_DEN");
    expect(r.body.solutionSteps).toEqual([]);
    const [att] = await query<{ error_tags: string[] }>("SELECT error_tags FROM attempts");
    expect(att!.error_tags).toContain("CON_FRAC_ADD_DEN");
    expect(r.body.nextItem.section).toBe("remediation");
    expect(r.body.nextItem.exercise.familyId).toBe("FRA.add");
    const next = await privateOf(r.body.nextItem.itemId);
    expect(next.fingerprint).not.toBe(ex.fingerprint);

    // open the whole ladder: past half the paid rungs the answer counts as guided
    const total = r.body.nextItem.exercise.hintCount;
    expect(total).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < total; i++) {
      const h = await call(Hint.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId }, body: { itemId: r.body.nextItem.itemId, hintIndex: i } });
      expect(h.status).toBe(200);
    }
    const [before] = await query<{ mastery_cached: string; independent_n: number }>("SELECT mastery_cached, independent_n FROM skill_state WHERE skill_id = 'FRA.add'");
    const guided = await attempt(f.studentCookie, s.sessionId, { itemId: r.body.nextItem.itemId, answer: await rightAnswer(r.body.nextItem.itemId) });
    expect(guided.body).toMatchObject({ correct: true, independent: false });
    const [after] = await query<{ mastery_cached: string; independent_n: number }>("SELECT mastery_cached, independent_n FROM skill_state WHERE skill_id = 'FRA.add'");
    expect(after).toEqual(before);
    expect(guided.body.earnedXp).toBe(2);
  });

  it("hint ladder: in order, first rung free, mastery kept up to half the paid rungs", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["NAT.divide"] } });
    const ex = await privateOf(s.item.itemId);
    const total = s.item.exercise.hintCount;
    expect(total).toBe(ex.hints.length + ex.workedSolution.filter((l: string) => !l.startsWith("Resultado:") && !l.startsWith("Comprobación:")).length);
    const hint = (i: number) => call(Hint.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId }, body: { itemId: s.item.itemId, hintIndex: i } });
    expect((await hint(1)).status).toBe(409);
    const h0 = await hint(0);
    expect(h0.body).toMatchObject({ kind: "hint", label: "Pista", hintIndex: 0, total, next: { xpCost: 3 } });
    const r = await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: await rightAnswer(s.item.itemId) });
    expect(r.body).toMatchObject({ correct: true, independent: true, earnedXp: 10 });
  });

  it("hint ladder: paid rungs cost XP; losesMastery flags the rung that crosses half", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["NAT.divide"] } });
    const total = s.item.exercise.hintCount;
    expect(total).toBe(3); // NAT.divide: 2 hints + 1 masked step
    const hint = (i: number) => call(Hint.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId }, body: { itemId: s.item.itemId, hintIndex: i } });
    await hint(0);
    const h1 = await hint(1);
    expect(h1.body).toMatchObject({ hintIndex: 1, next: { xpCost: 3, losesMastery: true } });
    // a reload sees how many rungs are already open, so the player can rebuild them
    expect((await get(f.studentCookie, s.sessionId)).body.item.hintsOpened).toBe(2);
    expect((await hint(0)).body).toMatchObject({ hintIndex: 0, next: { xpCost: 3, losesMastery: true } });
    const r = await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: await rightAnswer(s.item.itemId) });
    expect(r.body).toMatchObject({ correct: true, independent: true, earnedXp: 7 });
    const [att] = await query<{ hint_count: number }>("SELECT hint_count FROM attempts");
    expect(att!.hint_count).toBe(2);
  });

  it("public payloads never carry answers", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "mission" });
    const g = await get(f.studentCookie, s.sessionId);
    const text = JSON.stringify(g.body) + JSON.stringify(s);
    for (const k of ['"answer"', '"workedSolution"', '"errorSignatures"', '"seed"', '"params"', '"hints"', '"fingerprint"', '"templateKey"']) expect(text).not.toContain(k);
  });

  it("review is locked until finish; finish is idempotent", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
    expect((await call(Review.GET, "GET", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } })).status).toBe(403);
    await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: await wrongAnswer(s.item.itemId) });
    const a = await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } });
    const b = await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } });
    expect(a.status).toBe(200);
    expect(b.body).toEqual(a.body);
    const rv = await call(Review.GET, "GET", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } });
    expect(rv.status).toBe(200);
    expect(rv.body.items[0]).toMatchObject({ correct: false, answer: expect.anything(), workedSolution: expect.any(Array) });
  });

  it("another student's session is 404", async () => {
    const a = await family("a"), b = await family("b");
    const s = await start(a.studentCookie, { mode: "mission" });
    expect((await get(b.studentCookie, s.sessionId)).status).toBe(404);
    expect((await attempt(b.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: { text: "1" } })).status).toBe(404);
    expect((await get(a.guardianCookie, s.sessionId)).status).toBe(403);
  });

  it("concurrent submissions from two devices give one first attempt", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
    const answer = await rightAnswer(s.item.itemId);
    const rs = await Promise.all([0, 1, 2, 3].map(() => attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer })));
    expect(rs.every((r) => r.status === 200)).toBe(true);
    expect(rs.filter((r) => r.body.accepted).length).toBe(1);
    expect((await query("SELECT * FROM attempts")).length).toBe(1);
    expect((await query("SELECT * FROM xp_events")).length).toBe(1);
  });

  it("skip, pause and invalid input", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
    const inv = await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: { text: "1,2.3" } });
    expect(inv.body).toMatchObject({ accepted: false, reason: "invalid" });
    expect((await query("SELECT * FROM attempts")).length).toBe(0);
    const sk = await call(Skip.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId }, body: { itemId: s.item.itemId } });
    expect(sk.body.nextItem.itemId).not.toBe(s.item.itemId);
    expect((await query("SELECT * FROM xp_events")).length).toBe(0);
    const p = await call(Pause.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } });
    expect(p.body.state).toBe("paused");
    expect((await attempt(f.studentCookie, s.sessionId, { itemId: sk.body.nextItem.itemId, answer: { text: "1" } })).status).toBe(409);
  });
});

describe("modes", () => {
  it("diagnostic: 12 items, no hints, no lessons; second block creates a baseline", async () => {
    const f = await family();
    for (const block of [0, 1]) {
      const s = await start(f.studentCookie, { mode: "diagnostic" });
      expect(s.progress.target).toBe(12);
      expect((await call(Hint.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId }, body: { itemId: s.item.itemId, hintIndex: 0 } })).status).toBe(409);
      let item = s.item;
      while (item) {
        const r = await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: await wrongAnswer(item.itemId) });
        expect(r.body.lesson).toBeUndefined();
        expect(r.body.nextItem?.section ?? "diagnostic").toBe("diagnostic");
        item = r.body.nextItem;
      }
      await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } });
      expect((await query("SELECT * FROM diagnostic_baselines")).length).toBe(block);
    }
  });

  it("mission with 6+ answers counts for the streak and grants mission XP once", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "mission", missionMode: "short" });
    let item = s.item;
    while (item) item = (await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: await rightAnswer(item.itemId) })).body.nextItem;
    const sum = (await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } })).body;
    expect(sum).toMatchObject({ countsForStreak: true, answered: 6, accuracyIndependent: 1, streak: { current: 1 } });
    expect((await query("SELECT * FROM xp_events WHERE event_type = 'mission'")).length).toBe(1);
  });

  it("retry needs recent mistakes", async () => {
    const f = await family();
    expect((await call((await import("@app/api/v1/sessions/route")).POST, "POST", "/api/v1/sessions", { cookie: f.studentCookie, body: { mode: "retry" } })).status).toBe(409);
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
    await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: await wrongAnswer(s.item.itemId) });
    const r = await start(f.studentCookie, { mode: "retry" });
    expect(r.item.section).toBe("retry");
    expect(r.item.exercise.skillIds[0]).toBe("DEC.add");
  });
});

describe("hardening", () => {
  it("practice cannot reach units the guardian disabled", async () => {
    const f = await family();
    await query("UPDATE profile_settings SET enabled_units = '{DEC}' WHERE profile_id = $1", [f.profileId]);
    const r = await call((await import("@app/api/v1/sessions/route")).POST, "POST", "/api/v1/sessions", { cookie: f.studentCookie, body: { mode: "practice", scope: { skillIds: ["FRA.add"] } } });
    expect(r.status).toBe(409);
  });

  it("a mission finished on a later day earns no streak credit", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "mission", missionMode: "short" });
    let item = s.item;
    while (item) item = (await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: await rightAnswer(item.itemId) })).body.nextItem;
    await query("UPDATE sessions SET local_date = local_date - 3 WHERE id = $1", [s.sessionId]);
    await query("UPDATE attempts SET submitted_at = submitted_at - interval '3 days' WHERE profile_id = $1", [f.profileId]);
    const sum = (await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } })).body;
    expect(sum.countsForStreak).toBe(false);
    expect((await query("SELECT * FROM xp_events WHERE event_type = 'mission'")).length).toBe(0);
  });

  it("a mission started yesterday and finished with answers today credits today (midnight crossing, resume)", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "mission", missionMode: "short" });
    let item = s.item;
    for (let i = 0; i < 4 && item; i++) item = (await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: await rightAnswer(item.itemId) })).body.nextItem;
    await query("UPDATE sessions SET local_date = local_date - 1 WHERE id = $1", [s.sessionId]);
    await query("UPDATE attempts SET submitted_at = submitted_at - interval '1 day' WHERE profile_id = $1", [f.profileId]);
    while (item) item = (await attempt(f.studentCookie, s.sessionId, { itemId: item.itemId, answer: await rightAnswer(item.itemId) })).body.nextItem;
    const sum = (await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } })).body;
    expect(sum.countsForStreak).toBe(true);
    const days = await query<{ d: string; streak_credit: boolean }>("SELECT local_date::text d, streak_credit FROM daily_activity WHERE profile_id = $1 AND streak_credit", [f.profileId]);
    const today = (await query<{ today: string }>("SELECT (now() AT TIME ZONE 'Europe/Madrid')::date::text today"))[0]!.today;
    expect(days.map((x) => x.d)).toEqual([today]);
    expect((await query("SELECT * FROM xp_events WHERE event_type = 'mission'")).length).toBe(1);
  });
});
