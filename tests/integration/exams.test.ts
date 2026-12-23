import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import { canonicalInput } from "@/engine/grading";
import * as Sessions from "@app/api/v1/sessions/route";
import * as Session from "@app/api/v1/sessions/[id]/route";
import * as Answers from "@app/api/v1/sessions/[id]/answers/route";
import * as Hint from "@app/api/v1/sessions/[id]/hint/route";
import * as Finish from "@app/api/v1/sessions/[id]/finish/route";
import * as Review from "@app/api/v1/sessions/[id]/review/route";
import { call, resetData } from "./helpers";
import { family } from "./factory";
import { privateOf } from "./play";

beforeEach(resetData);
afterAll(closePool);

const startExam = async (cookie: string, blueprintId = "term45", timed = true) =>
  (await call(Sessions.POST, "POST", "/api/v1/sessions", { cookie, body: { mode: "exam", scope: { blueprintId }, timed } })).body;
const put = (cookie: string, id: string, body: Record<string, unknown>) => call(Answers.PUT, "PUT", "/x", { cookie, params: { id }, body });

/** Save the canonical answer for every part of an item. */
async function answerAll(cookie: string, id: string, itemId: string) {
  const ex = await privateOf(itemId);
  const canon = canonicalInput(ex.answer) as { parts?: Record<string, unknown> };
  const parts = ex.answer.kind === "steps" ? Object.entries(canon.parts!) : [["main", canon]];
  for (const [partId, input] of parts) expect((await put(cookie, id, { itemId, partId, input, revision: 1 })).status).toBe(200);
}

describe("exams", () => {
  it("a finished practice exam counts for the day's streak (spec: mission or simulacro)", async () => {
    const f = await family();
    const e = await startExam(f.studentCookie, "unit_DEC");
    await answerAll(f.studentCookie, e.sessionId, e.items[0].itemId);
    await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    const [d] = await query<{ streak_credit: boolean }>("SELECT streak_credit FROM daily_activity WHERE profile_id = $1", [f.profileId]);
    expect(d?.streak_credit).toBe(true);
    const P = await import("@app/api/v1/progress/route");
    expect((await call(P.GET, "GET", "/x", { cookie: f.studentCookie })).body.streak.current).toBe(1);
  });

  it("AC-11: term exam, no feedback during, exact 10 with A–D breakdown", async () => {
    const f = await family();
    const e = await startExam(f.studentCookie);
    expect(e.items.length).toBe(16);
    expect(Date.parse(e.deadlineAt) - Date.now()).toBeGreaterThan(44 * 60_000);
    const during = JSON.stringify((await call(Session.GET, "GET", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } })).body);
    for (const k of ['"answer"', '"workedSolution"', '"hints"', '"errorSignatures"', '"correct"']) expect(during).not.toContain(k);
    expect((await call(Hint.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId }, body: { itemId: e.items[0].itemId, hintIndex: 0 } })).status).toBe(409);
    expect((await call(Review.GET, "GET", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } })).status).toBe(403);

    // drafts with revisions
    const first = e.items[0];
    const ex0 = await privateOf(first.itemId);
    const p0 = ex0.answer.kind === "steps" ? first.exercise.parts[0].id : "main";
    expect((await put(f.studentCookie, e.sessionId, { itemId: first.itemId, partId: p0, input: { text: "1" }, revision: 1 })).body.revision).toBe(1);
    expect((await put(f.studentCookie, e.sessionId, { itemId: first.itemId, partId: p0, input: { text: "2" }, revision: 1 })).status).toBe(409);
    expect((await put(f.studentCookie, e.sessionId, { itemId: first.itemId, partId: p0, input: { text: "2" }, revision: 2 })).body.revision).toBe(2);
    await query("DELETE FROM exam_answers");

    for (const it of e.items) await answerAll(f.studentCookie, e.sessionId, it.itemId);
    const r = await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    expect(r.body).toMatchObject({ raw: "10", max: "10", grade10: 10, attemptIndex: 1, remediationSkills: [], xp: 30 });
    expect(r.body.byCriterion).toEqual({
      A: { points: "5", max: "5", pct: 100, points80: 80, level: 8 }, B: { points: "3/2", max: "3/2", pct: 100, points80: 80, level: 8 },
      C: { points: "3/2", max: "3/2", pct: 100, points80: 80, level: 8 }, D: { points: "2", max: "2", pct: 100, points80: 80, level: 8 },
    });
    expect((await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } })).body).toEqual(r.body);
    expect((await query<{ rubric_json: { scoringVersion: number } }>("SELECT rubric_json FROM exam_results"))[0]!.rubric_json.scoringVersion).toBe(2);
    expect((await query("SELECT * FROM xp_events WHERE event_type = 'exam'")).length).toBe(1);
    const rv = await call(Review.GET, "GET", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    expect(rv.body.items[0].workedSolution.length).toBeGreaterThan(0);
  });

  it("review shows each saved exam answer as typed and its real grade; unanswered ones are blank", async () => {
    const f = await family();
    const e = await startExam(f.studentCookie, "unit_FRA");
    const single = e.items.filter((i: { exercise: { parts?: unknown } }) => !i.exercise.parts);
    const [first, second, untouched] = single;
    await answerAll(f.studentCookie, e.sessionId, first.itemId);
    expect((await put(f.studentCookie, e.sessionId, { itemId: second.itemId, partId: "main", input: { text: "999/1000" }, revision: 1 })).status).toBe(200);
    const last = e.items[e.items.length - 1];
    const lastEx = await privateOf(last.itemId);
    expect(lastEx.answer.kind).toBe("steps");
    const canonLast = canonicalInput(lastEx.answer) as { parts: Record<string, unknown> };
    const [p0, v0] = Object.entries(canonLast.parts)[0]!;
    expect((await put(f.studentCookie, e.sessionId, { itemId: last.itemId, partId: p0, input: v0, revision: 1 })).status).toBe(200);
    await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });

    const rv = (await call(Review.GET, "GET", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } })).body;
    const byId = new Map(rv.items.map((i: { itemId: string }) => [i.itemId, i]));
    const r0 = byId.get(first.itemId) as Record<string, unknown>, r1 = byId.get(second.itemId) as Record<string, unknown>, rl = byId.get(last.itemId) as Record<string, unknown>;
    expect(r0).toMatchObject({ input: canonicalInput((await privateOf(first.itemId)).answer), correct: true, points: { earned: "1", max: "1" } });
    expect(r1).toMatchObject({ input: { text: "999/1000" }, correct: false, points: { earned: "0" } });
    expect(rl).toMatchObject({ input: { parts: { [p0]: v0 } }, correct: false });
    expect(byId.get(untouched.itemId)).toMatchObject({ input: null, correct: false, state: "skipped" });
    expect(rv.result).toMatchObject({ raw: expect.any(String), max: "10" });
  });

  it("expiry grades saved answers; late saves are kept as late and ignored", async () => {
    const f = await family();
    const e = await startExam(f.studentCookie, "unit_DEC");
    const target = e.items.find((i: { exercise: { parts?: unknown } }) => !i.exercise.parts);
    await answerAll(f.studentCookie, e.sessionId, target.itemId);
    await query("UPDATE sessions SET deadline_at = now() - interval '1 minute' WHERE id = $1", [e.sessionId]);
    const other = e.items.find((i: { itemId: string; exercise: { parts?: unknown } }) => i.itemId !== target.itemId && !i.exercise.parts);
    const late = await put(f.studentCookie, e.sessionId, { itemId: other.itemId, partId: "main", input: canonicalInput((await privateOf(other.itemId)).answer), revision: 1 });
    expect(late.body).toMatchObject({ late: true, stored: true });
    const g = await call(Session.GET, "GET", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    expect(g.body.state).toBe("completed");
    expect(Number(eval(g.body.result.raw))).toBeCloseTo(Number(eval(target.points)), 6);
    expect((await query("SELECT late FROM exam_answers WHERE session_item_id = $1", [other.itemId]))[0]).toMatchObject({ late: true });
    expect((await query("SELECT source, scope_json FROM assignments"))[0]).toMatchObject({ source: "exam", scope_json: { label: "Práctica después del examen" } });
  });

  it("untimed exam has no deadline; a retake is attempt 2", async () => {
    const f = await family();
    const a = await startExam(f.studentCookie, "unit_FRA", false);
    expect(a.deadlineAt).toBeNull();
    await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: a.sessionId } });
    const b = await startExam(f.studentCookie, "unit_FRA", false);
    expect(b.sessionId).not.toBe(a.sessionId);
    const r = await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: b.sessionId } });
    expect(r.body).toMatchObject({ attemptIndex: 2, raw: "0" });
    const open = await query<{ guardian_id: string | null }>("SELECT guardian_id FROM assignments WHERE state = 'open'");
    expect(open).toEqual([{ guardian_id: null }]);
  });
});
