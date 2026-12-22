import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import { canonicalInput } from "@/engine/grading";
import * as Sessions from "@app/api/v1/sessions/route";
import * as Answers from "@app/api/v1/sessions/[id]/answers/route";
import * as Finish from "@app/api/v1/sessions/[id]/finish/route";
import * as Review from "@app/api/v1/sessions/[id]/review/route";
import * as Questions from "@app/api/v1/guardian/questions/route";
import * as Question from "@app/api/v1/guardian/questions/[id]/route";
import * as Papers from "@app/api/v1/guardian/papers/route";
import * as Paper from "@app/api/v1/guardian/papers/[id]/route";
import * as Sandbox from "@app/api/v1/guardian/sandbox/route";
import * as Assignments from "@app/api/v1/guardian/assignments/route";
import * as Profiles from "@app/api/v1/guardian/profiles/route";
import * as Profile from "@app/api/v1/guardian/profiles/[id]/route";
import * as Report from "@app/api/v1/guardian/profiles/[id]/report/route";
import * as Me from "@app/api/v1/auth/me/route";
import { call, resetData } from "./helpers";
import { family } from "./factory";
import { privateOf } from "./play";

beforeEach(resetData);
afterAll(closePool);

const Q_NUM = { skillId: "FRA.equiv", level: 1, prompt: "Write 3/4 as a decimal.", answer: { kind: "number", value: "0,75", require: "decimal" }, workedSolution: ["3 ÷ 4 = 0,75"] };
const Q_MC = { skillId: "DEC.order", level: 2, prompt: "Which is largest?", answer: { kind: "choice", choices: [{ text: "0,5", correct: false }, { text: "0,75", correct: true }, { text: "0,705", correct: false }] }, workedSolution: [] };

async function makePaper(cookie: string) {
  const q1 = await call(Questions.POST, "POST", "/x", { cookie, body: Q_NUM });
  expect(q1.status).toBe(200);
  const q2 = await call(Questions.POST, "POST", "/x", { cookie, body: Q_MC });
  const p = await call(Papers.POST, "POST", "/x", {
    cookie, body: {
      name: "Fractions check", minutes: 20, slots: [
        { kind: "bank", skillId: "DEC.order", level: 1, count: 2, criterion: "A", points: "1" },
        { kind: "question", questionId: q1.body.id, criterion: "B", points: "2" },
        { kind: "question", questionId: q2.body.id, criterion: "D", points: "1" },
      ],
    },
  });
  expect(p.status).toBe(200);
  return { paperId: p.body.id as string, q1: q1.body.id as string, q2: q2.body.id as string };
}

const startExam = (cookie: string, blueprintId: string, timed = true) => call(Sessions.POST, "POST", "/x", { cookie, body: { mode: "exam", scope: { blueprintId }, timed } });
const put = (cookie: string, id: string, body: Record<string, unknown>) => call(Answers.PUT, "PUT", "/x", { cookie, params: { id }, body });

async function answerAll(cookie: string, id: string, items: { itemId: string }[]) {
  for (const it of items) {
    const ex = await privateOf(it.itemId);
    const canon = canonicalInput(ex.answer) as { parts?: Record<string, unknown> };
    const parts = ex.answer.kind === "steps" ? Object.entries(canon.parts!) : [["main", canon]];
    for (const [partId, input] of parts) expect((await put(cookie, id, { itemId: it.itemId, partId, input, revision: 1 })).status).toBe(200);
  }
}

describe("custom papers", () => {
  it("guardian builds a paper; the student takes it and gets an exact 10 with A–D", async () => {
    const f = await family();
    const { paperId } = await makePaper(f.guardianCookie);
    const list = await call(Papers.GET, "GET", "/x", { cookie: f.guardianCookie });
    expect(list.body.papers.find((p: { id: string }) => p.id === paperId)).toMatchObject({ name: "Fractions check", minutes: 20, questions: 4, custom: true });
    expect(list.body.papers.some((p: { id: string }) => p.id === "term45")).toBe(true);

    const e = await startExam(f.studentCookie, paperId);
    expect(e.status).toBe(200);
    expect(e.body.items).toHaveLength(4);
    const pub = JSON.stringify(e.body);
    for (const k of ['"answer"', '"workedSolution"', '"correct"', '"display"', '"choiceIds"']) expect(pub).not.toContain(k);
    expect(e.body.items.map((i: { points: string }) => i.points)).toEqual(["2", "2", "4", "2"]);
    await answerAll(f.studentCookie, e.body.sessionId, e.body.items);
    const r = await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.body.sessionId } });
    expect(r.body).toMatchObject({ raw: "10", max: "10", grade10: 10, blueprintId: paperId });
    expect(r.body.byCriterion.B).toMatchObject({ points: "4", max: "4" });
  });

  it("number questions accept equivalent forms from the student", async () => {
    const f = await family();
    const q = await call(Questions.POST, "POST", "/x", { cookie: f.guardianCookie, body: { ...Q_NUM, answer: { kind: "number", value: "0,75", require: "any" } } });
    const p = await call(Papers.POST, "POST", "/x", { cookie: f.guardianCookie, body: { name: "One", minutes: 5, slots: [{ kind: "question", questionId: q.body.id, criterion: "A", points: "1" }] } });
    const e = (await startExam(f.studentCookie, p.body.id)).body;
    await put(f.studentCookie, e.sessionId, { itemId: e.items[0].itemId, partId: "main", input: { text: "3/4" }, revision: 1 });
    const r = await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    expect(r.body.grade10).toBe(10);
  });

  it("rejects bad questions and papers with 400", async () => {
    const f = await family();
    expect((await call(Questions.POST, "POST", "/x", { cookie: f.guardianCookie, body: { ...Q_NUM, answer: { kind: "number", value: "two", require: "any" } } })).status).toBe(400);
    expect((await call(Questions.POST, "POST", "/x", { cookie: f.guardianCookie, body: { ...Q_NUM, extra: 1 } })).status).toBe(400);
    expect((await call(Papers.POST, "POST", "/x", { cookie: f.guardianCookie, body: { name: "x", minutes: 20, slots: [] } })).status).toBe(400);
    expect((await call(Papers.POST, "POST", "/x", { cookie: f.guardianCookie, body: { name: "x", minutes: 200, slots: [{ kind: "bank", skillId: "DEC.order", level: 1, count: 1, criterion: "A", points: "1" }] } })).status).toBe(400);
  });

  it("another family's questions and papers are invisible (404) and students cannot use guardian APIs (403)", async () => {
    const a = await family();
    const b = await family();
    const { paperId, q1 } = await makePaper(a.guardianCookie);
    expect((await call(Paper.GET, "GET", "/x", { cookie: b.guardianCookie, params: { id: paperId } })).status).toBe(404);
    expect((await call(Paper.DELETE, "DELETE", "/x", { cookie: b.guardianCookie, params: { id: paperId } })).status).toBe(404);
    expect((await call(Question.PUT, "PUT", "/x", { cookie: b.guardianCookie, params: { id: q1 }, body: Q_NUM })).status).toBe(404);
    expect((await call(Papers.GET, "GET", "/x", { cookie: b.guardianCookie })).body.papers.some((p: { id: string }) => p.id === paperId)).toBe(false);
    expect((await startExam(b.studentCookie, paperId)).status).toBe(404);
    // B cannot reference A's question in its own paper
    expect((await call(Papers.POST, "POST", "/x", { cookie: b.guardianCookie, body: { name: "x", minutes: 10, slots: [{ kind: "question", questionId: q1, criterion: "A", points: "1" }] } })).status).toBe(404);
    expect((await call(Assignments.POST, "POST", "/x", { cookie: b.guardianCookie, body: { profileId: b.profileId, paperId, timed: true } })).status).toBe(404);
    for (const [h, m] of [[Questions.GET, "GET"], [Questions.POST, "POST"], [Papers.GET, "GET"], [Papers.POST, "POST"], [Sandbox.POST, "POST"]] as const)
      expect((await call(h, m, "/x", { cookie: a.studentCookie, body: m === "POST" ? Q_NUM : undefined })).status, m).toBe(403);
    expect((await call(Paper.GET, "GET", "/x", { cookie: a.studentCookie, params: { id: paperId } })).status).toBe(403);
  });

  it("an archived question still reviews correctly in old exams and leaves new papers", async () => {
    const f = await family();
    const { paperId, q1 } = await makePaper(f.guardianCookie);
    const e = (await startExam(f.studentCookie, paperId)).body;
    await answerAll(f.studentCookie, e.sessionId, e.items);
    await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    expect((await call(Question.DELETE, "DELETE", "/x", { cookie: f.guardianCookie, params: { id: q1 } })).status).toBe(200);
    const rv = await call(Review.GET, "GET", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    expect(rv.status).toBe(200);
    expect(JSON.stringify(rv.body)).toContain("3 ÷ 4 = 0,75");
    expect((await call(Questions.GET, "GET", "/x", { cookie: f.guardianCookie })).body.questions.some((q: { id: string }) => q.id === q1)).toBe(false);
    // the paper still references an archived question: starting it is refused cleanly
    expect((await startExam(f.studentCookie, paperId)).status).toBe(409);
  });

  it("an open exam for a different paper blocks a new one (409) instead of silently reopening", async () => {
    const f = await family();
    const first = await startExam(f.studentCookie, "unit_DEC");
    expect(first.status).toBe(200);
    expect((await startExam(f.studentCookie, "unit_DEC")).body.sessionId).toBe(first.body.sessionId);
    const other = await startExam(f.studentCookie, "unit_FRA");
    expect(other.status).toBe(409);
    expect(other.body.error).toBe("exam_open");
  });
});

describe("assigned papers", () => {
  it("guardian assigns a timed paper; the student's timed:false is ignored; finishing marks it done", async () => {
    const f = await family();
    const { paperId } = await makePaper(f.guardianCookie);
    const as = await call(Assignments.POST, "POST", "/x", { cookie: f.guardianCookie, body: { profileId: f.profileId, paperId, timed: true, label: "Before Friday" } });
    expect(as.status).toBe(200);
    const listed = (await call(Assignments.GET, "GET", "/x", { cookie: f.guardianCookie })).body.assignments[0];
    expect(listed).toMatchObject({ paperId, paperName: "Fractions check", timed: true, state: "open" });
    const e = (await startExam(f.studentCookie, paperId, false)).body;
    expect(e.deadlineAt).not.toBeNull();
    expect(Date.parse(e.deadlineAt) - Date.now()).toBeGreaterThan(19 * 60_000);
    await answerAll(f.studentCookie, e.sessionId, e.items);
    await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    const [row] = await query<{ state: string }>("SELECT state FROM assignments WHERE id = $1", [as.body.id]);
    expect(row!.state).toBe("done");
  });

  it("an untimed exam opened before a timed assignment does not complete it", async () => {
    const f = await family();
    const e = (await startExam(f.studentCookie, "unit_DEC", false)).body;
    expect(e.deadlineAt).toBeNull();
    const as = await call(Assignments.POST, "POST", "/x", { cookie: f.guardianCookie, body: { profileId: f.profileId, paperId: "unit_DEC", timed: true } });
    expect((await startExam(f.studentCookie, "unit_DEC", false)).body.sessionId).toBe(e.sessionId);
    await answerAll(f.studentCookie, e.sessionId, e.items);
    await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: e.sessionId } });
    const [row] = await query<{ state: string }>("SELECT state FROM assignments WHERE id = $1", [as.body.id]);
    expect(row!.state).toBe("open");
  });

  it("a case-variant paper id is the same paper (assignment timer still binds)", async () => {
    const f = await family();
    const { paperId } = await makePaper(f.guardianCookie);
    await call(Assignments.POST, "POST", "/x", { cookie: f.guardianCookie, body: { profileId: f.profileId, paperId, timed: true } });
    const e = (await startExam(f.studentCookie, paperId.toUpperCase().replace("CUSTOM:", "custom:"), false)).body;
    expect(e.blueprintId).toBe(paperId);
    expect(e.deadlineAt).not.toBeNull();
  });

  it("built-in papers can be assigned too, untimed", async () => {
    const f = await family();
    const as = await call(Assignments.POST, "POST", "/x", { cookie: f.guardianCookie, body: { profileId: f.profileId, paperId: "unit_DEC", timed: false } });
    expect(as.status).toBe(200);
    const e = (await startExam(f.studentCookie, "unit_DEC", true)).body;
    expect(e.deadlineAt).toBeNull();
    expect((await call(Assignments.POST, "POST", "/x", { cookie: f.guardianCookie, body: { profileId: f.profileId, paperId: "nope", timed: false } })).status).toBe(404);
  });
});

describe("guardian sandbox", () => {
  it("is created once, lets the guardian take any paper, and stays out of family views", async () => {
    const f = await family();
    // without a sandbox the guardian cannot use student APIs
    expect((await startExam(f.guardianCookie, "unit_DEC")).status).toBe(403);
    const s1 = await call(Sandbox.POST, "POST", "/x", { cookie: f.guardianCookie });
    const s2 = await call(Sandbox.POST, "POST", "/x", { cookie: f.guardianCookie });
    expect(s1.status).toBe(200);
    expect(s2.body.profileId).toBe(s1.body.profileId);
    const me = await call(Me.GET, "GET", "/x", { cookie: f.guardianCookie });
    expect(me.body).toMatchObject({ role: "guardian", sandbox: true });

    const { paperId } = await makePaper(f.guardianCookie);
    const e = await startExam(f.guardianCookie, paperId);
    expect(e.status).toBe(200);
    await answerAll(f.guardianCookie, e.body.sessionId, e.body.items);
    expect((await call(Finish.POST, "POST", "/x", { cookie: f.guardianCookie, params: { id: e.body.sessionId } })).body.grade10).toBe(10);
    expect((await call(Review.GET, "GET", "/x", { cookie: f.guardianCookie, params: { id: e.body.sessionId } })).status).toBe(200);
    // practice works too
    expect((await call(Sessions.POST, "POST", "/x", { cookie: f.guardianCookie, body: { mode: "practice", scope: { skillIds: ["NAT.tables"] } } })).status).toBe(200);

    const profiles = (await call(Profiles.GET, "GET", "/x", { cookie: f.guardianCookie })).body.profiles;
    expect(profiles.map((p: { profileId: string }) => p.profileId)).toEqual([f.profileId]);
    expect((await call(Report.GET, "GET", "/x", { cookie: f.guardianCookie, params: { id: s1.body.profileId } })).status).toBe(404);
    expect((await call(Profile.DELETE, "DELETE", "/x", { cookie: f.guardianCookie, params: { id: s1.body.profileId }, body: { confirmAlias: "Práctica del tutor" } })).status).toBe(404);
    expect((await call(Assignments.POST, "POST", "/x", { cookie: f.guardianCookie, body: { profileId: s1.body.profileId, paperId: "unit_DEC", timed: true } })).status).toBe(404);
    // remediation assignments created by the sandbox exam never show in the guardian's list
    expect((await call(Assignments.GET, "GET", "/x", { cookie: f.guardianCookie })).body.assignments.every((x: { profileId: string }) => x.profileId !== s1.body.profileId)).toBe(true);

    // guardian APIs still work for the guardian
    expect((await call(Papers.GET, "GET", "/x", { cookie: f.guardianCookie })).status).toBe(200);
  });

  it("the sandbox never appears on the family board", async () => {
    const f = await family();
    await query("UPDATE profile_settings SET sharing_opt_in = true WHERE profile_id = $1", [f.profileId]);
    const s = await call(Sandbox.POST, "POST", "/x", { cookie: f.guardianCookie });
    await query("UPDATE profile_settings SET sharing_opt_in = true WHERE profile_id = $1", [s.body.profileId]);
    const L = await import("@app/api/v1/leaderboard/route");
    const r = await call(L.GET, "GET", "/api/v1/leaderboard?scope=family", { cookie: f.guardianCookie });
    expect(r.body.visible).toBe(false);
    expect(r.body.reason).toBe("too_few");
  });
});
