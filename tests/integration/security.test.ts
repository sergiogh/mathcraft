import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import * as Sessions from "@app/api/v1/sessions/route";
import * as Session from "@app/api/v1/sessions/[id]/route";
import * as Attempts from "@app/api/v1/sessions/[id]/attempts/route";
import * as Hint from "@app/api/v1/sessions/[id]/hint/route";
import * as Skip from "@app/api/v1/sessions/[id]/skip/route";
import * as Pause from "@app/api/v1/sessions/[id]/pause/route";
import * as Finish from "@app/api/v1/sessions/[id]/finish/route";
import * as Review from "@app/api/v1/sessions/[id]/review/route";
import * as Answers from "@app/api/v1/sessions/[id]/answers/route";
import * as Progress from "@app/api/v1/progress/route";
import * as History from "@app/api/v1/history/route";
import * as Leaderboard from "@app/api/v1/leaderboard/route";
import * as Profiles from "@app/api/v1/guardian/profiles/route";
import * as Profile from "@app/api/v1/guardian/profiles/[id]/route";
import * as Report from "@app/api/v1/guardian/profiles/[id]/report/route";
import * as GSettings from "@app/api/v1/guardian/profiles/[id]/settings/route";
import * as Export from "@app/api/v1/guardian/profiles/[id]/export/route";
import * as Signout from "@app/api/v1/guardian/profiles/[id]/signout/route";
import * as Invite from "@app/api/v1/guardian/profiles/[id]/invite/route";
import * as Notes from "@app/api/v1/guardian/profiles/[id]/notes/route";
import * as Reset from "@app/api/v1/guardian/profiles/[id]/reset-diagnostic/route";
import * as Assign from "@app/api/v1/guardian/assignments/route";
import * as AssignOne from "@app/api/v1/guardian/assignments/[id]/route";
import * as Reauth from "@app/api/v1/auth/reauth/route";
import { call, resetData } from "./helpers";
import { family, PASSWORD } from "./factory";
import { attempt, rightAnswer, start } from "./play";

type F = Awaited<ReturnType<typeof family>>;
let A: F, B: F;
let aSession: string, aItem: string, aExam: string, aExamItem: string, aAssignment: string;

beforeAll(async () => {
  await resetData();
  A = await family("secA");
  B = await family("secB");
  await query("UPDATE profiles SET alias = 'AliceSecret' WHERE id = $1", [A.profileId]);
  await query("UPDATE families SET ranking_enabled = true");
  await query("UPDATE profile_settings SET sharing_opt_in = true");
  const s = await start(A.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
  aSession = s.sessionId; aItem = s.item.itemId;
  await attempt(A.studentCookie, aSession, { itemId: aItem, answer: await rightAnswer(aItem) });
  const e = await start(A.studentCookie, { mode: "exam", scope: { blueprintId: "unit_DEC" } });
  aExam = e.sessionId; aExamItem = e.items[0].itemId;
  const as = await call(Assign.POST, "POST", "/x", { cookie: A.guardianCookie, body: { profileId: A.profileId, skillIds: ["DEC.add"] } });
  aAssignment = as.body.assignmentId ?? as.body.id;
  await call(Notes.POST, "POST", "/x", { cookie: A.guardianCookie, params: { id: A.profileId }, body: { text: "private note about A" } });
  await call(Reauth.POST, "POST", "/x", { cookie: B.guardianCookie, body: { password: PASSWORD } });
});
afterAll(closePool);

/** No byte of family A may appear in a response to family B. */
function leaksNothing(r: { status: number; body: unknown }) {
  const text = JSON.stringify(r.body ?? "");
  for (const secret of ["AliceSecret", A.profileId, A.studentEmail, A.guardianEmail, "private note about A"]) expect(text).not.toContain(secret);
}
const denied = (r: { status: number; body: unknown }) => { expect([403, 404]).toContain(r.status); leaksNothing(r); };

describe("AC-12 cross-family isolation", () => {
  it("family B student cannot touch family A sessions", async () => {
    const id = aSession, p = { params: { id } }, c = B.studentCookie;
    denied(await call(Session.GET, "GET", "/x", { cookie: c, ...p }));
    denied(await call(Review.GET, "GET", "/x", { cookie: c, ...p }));
    denied(await call(Attempts.POST, "POST", "/x", { cookie: c, ...p, body: { itemId: aItem, idempotencyKey: crypto.randomUUID(), answer: { text: "1" }, activeMs: 1000 } }));
    denied(await call(Hint.POST, "POST", "/x", { cookie: c, ...p, body: { itemId: aItem, hintIndex: 0 } }));
    denied(await call(Skip.POST, "POST", "/x", { cookie: c, ...p, body: { itemId: aItem } }));
    denied(await call(Pause.POST, "POST", "/x", { cookie: c, ...p, body: {} }));
    denied(await call(Finish.POST, "POST", "/x", { cookie: c, ...p, body: {} }));
    denied(await call(Answers.PUT, "PUT", "/x", { cookie: c, params: { id: aExam }, body: { itemId: aExamItem, partId: "main", input: { text: "1" }, revision: 1 } }));
    denied(await call(Answers.PATCH, "PATCH", "/x", { cookie: c, params: { id: aExam }, body: { itemId: aExamItem, flagged: true } }));
    const n = (await query<{ n: string }>("SELECT count(*) n FROM exam_answers ea JOIN session_items si ON si.id = ea.session_item_id WHERE si.session_id = $1", [aExam]))[0]!.n;
    expect(Number(n)).toBe(0);
  });

  it("progress and history ignore a smuggled profile id", async () => {
    const pr = await call(Progress.GET, "GET", `/api/v1/progress?profileId=${A.profileId}`, { cookie: B.studentCookie });
    expect(pr.status).toBe(200);
    expect(pr.body.d30.n).toBe(0);
    leaksNothing(pr);
    const h = await call(History.GET, "GET", `/api/v1/history?profileId=${A.profileId}`, { cookie: B.studentCookie });
    expect(h.body.sessions).toEqual([]);
  });

  it("the family leaderboard never shows another family", async () => {
    for (const cookie of [B.studentCookie, B.guardianCookie]) leaksNothing(await call(Leaderboard.GET, "GET", "/api/v1/leaderboard?scope=family", { cookie }));
  });

  it("family B guardian gets 404 on every family A profile resource", async () => {
    const p = { params: { id: A.profileId } }, c = B.guardianCookie;
    denied(await call(Report.GET, "GET", "/x", { cookie: c, ...p }));
    denied(await call(GSettings.GET, "GET", "/x", { cookie: c, ...p }));
    denied(await call(GSettings.PATCH, "PATCH", "/x", { cookie: c, ...p, body: { sessionMinutes: 10 } }));
    denied(await call(Export.GET, "GET", "/x?format=json", { cookie: c, ...p }));
    denied(await call(Signout.POST, "POST", "/x", { cookie: c, ...p }));
    denied(await call(Invite.POST, "POST", "/x", { cookie: c, ...p }));
    denied(await call(Notes.GET, "GET", "/x", { cookie: c, ...p }));
    denied(await call(Notes.POST, "POST", "/x", { cookie: c, ...p, body: { text: "x" } }));
    denied(await call(Reset.POST, "POST", "/x", { cookie: c, ...p }));
    denied(await call(Profile.DELETE, "DELETE", "/x", { cookie: c, ...p, body: { confirmAlias: "AliceSecret" } }));
    denied(await call(Assign.POST, "POST", "/x", { cookie: c, body: { profileId: A.profileId, skillIds: ["DEC.add"] } }));
    denied(await call(AssignOne.PATCH, "PATCH", "/x", { cookie: c, params: { id: aAssignment }, body: { state: "cancelled" } }));
    leaksNothing(await call(Profiles.GET, "GET", "/x", { cookie: c }));
    leaksNothing(await call(Assign.GET, "GET", "/x", { cookie: c }));
    const n = (await query<{ n: string }>("SELECT count(*) n FROM profiles WHERE id = $1", [A.profileId]))[0]!.n;
    expect(Number(n)).toBe(1);
    const [st] = await query<{ state: string }>("SELECT state FROM assignments WHERE id = $1", [aAssignment]);
    expect(st!.state).toBe("open");
  });

  it("a student is forbidden from every guardian endpoint, even for their own profile", async () => {
    const p = { params: { id: A.profileId } }, c = A.studentCookie;
    for (const r of [
      await call(Profiles.GET, "GET", "/x", { cookie: c }),
      await call(Report.GET, "GET", "/x", { cookie: c, ...p }),
      await call(GSettings.PATCH, "PATCH", "/x", { cookie: c, ...p, body: { sessionMinutes: 30 } }),
      await call(Export.GET, "GET", "/x?format=json", { cookie: c, ...p }),
      await call(Notes.GET, "GET", "/x", { cookie: c, ...p }),
      await call(Assign.POST, "POST", "/x", { cookie: c, body: { profileId: A.profileId, skillIds: ["DEC.add"] } }),
      await call(Profile.DELETE, "DELETE", "/x", { cookie: c, ...p, body: { confirmAlias: "AliceSecret" } }),
    ]) expect(r.status).toBe(403);
  });

  it("forged fields are rejected by strict schemas", async () => {
    const c = A.studentCookie;
    expect((await call(Sessions.POST, "POST", "/x", { cookie: c, body: { mode: "practice", profileId: B.profileId } })).status).toBe(400);
    const r = await call(Attempts.POST, "POST", "/x", { cookie: c, params: { id: aSession }, body: { itemId: aItem, idempotencyKey: crypto.randomUUID(), answer: { text: "1" }, activeMs: 1000, earnedXp: 500 } });
    expect(r.status).toBe(400);
    const xp = (await query<{ xp: string }>("SELECT COALESCE(sum(points),0) xp FROM xp_events WHERE profile_id = $1", [A.profileId]))[0]!.xp;
    expect(Number(xp)).toBeLessThan(500);
  });
});
