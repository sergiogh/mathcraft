import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import * as Profiles from "@app/api/v1/guardian/profiles/route";
import * as Profile from "@app/api/v1/guardian/profiles/[id]/route";
import * as Report from "@app/api/v1/guardian/profiles/[id]/report/route";
import * as GSettings from "@app/api/v1/guardian/profiles/[id]/settings/route";
import * as Export from "@app/api/v1/guardian/profiles/[id]/export/route";
import * as Signout from "@app/api/v1/guardian/profiles/[id]/signout/route";
import * as Invite from "@app/api/v1/guardian/profiles/[id]/invite/route";
import * as Notes from "@app/api/v1/guardian/profiles/[id]/notes/route";
import * as Assign from "@app/api/v1/guardian/assignments/route";
import * as Reset from "@app/api/v1/guardian/profiles/[id]/reset-diagnostic/route";
import * as Reauth from "@app/api/v1/auth/reauth/route";
import * as Login from "@app/api/v1/auth/login/route";
import * as Setup from "@app/api/v1/auth/setup/route";
import * as Progress from "@app/api/v1/progress/route";
import * as Leaderboard from "@app/api/v1/leaderboard/route";
import { GET as Cron } from "@app/api/cron/retention/route";
import { fluency } from "@/server/services/progress";
import { UNITS } from "@/curriculum/units";
import { call, mkReq, resetData, tokenFromLink } from "./helpers";
import { addStudent, family, PASSWORD } from "./factory";
import { attempt, rightAnswer, start, wrongAnswer } from "./play";

beforeEach(resetData);
afterAll(closePool);

const reauth = (cookie: string) => call(Reauth.POST, "POST", "/api/v1/auth/reauth", { cookie, body: { password: PASSWORD } });
const p = (id: string) => ({ params: { id } });

describe("guardian", () => {
  it("creates a student and hands over a one-time link", async () => {
    const f = await family();
    const r = await call(Profiles.POST, "POST", "/x", { cookie: f.guardianCookie, body: { email: "new.kid@example.test", alias: "Nova" } });
    expect(r.body.link).toMatch(/\/setup#/);
    expect((await call(Profiles.POST, "POST", "/x", { cookie: f.guardianCookie, body: { email: "NEW.kid@example.test", alias: "X" } })).status).toBe(409);
    const ok = await call(Setup.POST, "POST", "/x", { body: { token: tokenFromLink(r.body.link), password: PASSWORD, avatarId: "owl" } });
    expect(ok.body.role).toBe("student");
    const list = await call(Profiles.GET, "GET", "/x", { cookie: f.guardianCookie });
    expect(list.body.profiles.map((x: { alias: string }) => x.alias)).toContain("Nova");
    await query("UPDATE auth_sessions SET reauth_at = now() - interval '11 minutes'");
    expect((await call(Invite.POST, "POST", "/x", { cookie: f.guardianCookie, ...p(r.body.profileId) })).body.error).toBe("reauth_required");
    await reauth(f.guardianCookie);
    const again = await call(Invite.POST, "POST", "/x", { cookie: f.guardianCookie, ...p(r.body.profileId) });
    expect(again.body.purpose).toBe("reset");
    expect((await call(Profiles.POST, "POST", "/x", { cookie: f.studentCookie, body: { email: "z@example.test", alias: "Z" } })).status).toBe(403);
  });

  it("settings, notes, assignments, sign-out, all audited", async () => {
    const f = await family();
    const s = await call(GSettings.PATCH, "PATCH", "/x", { cookie: f.guardianCookie, ...p(f.profileId), body: { enabledUnits: ["DEC", "FRA"], sessionMinutes: 15, retentionMonths: 6 } });
    expect(s.body).toMatchObject({ enabledUnits: ["DEC", "FRA"], sessionMinutes: 15, retentionMonths: 6 });
    expect((await call(GSettings.PATCH, "PATCH", "/x", { cookie: f.guardianCookie, ...p(f.profileId), body: { timezone: "Mars/Olympus" } })).status).toBe(400);
    // ticking every unit is stored as "all units", so units added later are on too
    const all = UNITS.map((u) => u.id);
    expect((await call(GSettings.PATCH, "PATCH", "/x", { cookie: f.guardianCookie, ...p(f.profileId), body: { enabledUnits: all } })).body.enabledUnits).toEqual([]);
    await call(Notes.POST, "POST", "/x", { cookie: f.guardianCookie, ...p(f.profileId), body: { text: "Great week" } });
    expect((await call(Notes.GET, "GET", "/x", { cookie: f.guardianCookie, ...p(f.profileId) })).body.notes[0].text).toBe("Great week");
    expect((await call(Assign.POST, "POST", "/x", { cookie: f.guardianCookie, body: { profileId: f.profileId, skillIds: ["DEC.add"] } })).status).toBe(200);
    expect((await call(Signout.POST, "POST", "/x", { cookie: f.guardianCookie, ...p(f.profileId) })).body.revoked).toBeGreaterThan(0);
    expect((await call(Progress.GET, "GET", "/x", { cookie: f.studentCookie })).status).toBe(401);
    const actions = (await query<{ action: string }>("SELECT action FROM audit_events ORDER BY created_at")).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["settings.updated", "note.created", "assignment.created", "student.signed_out"]));
  });

  it("report has counts, items with solutions and alerts", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
    await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: await wrongAnswer(s.item.itemId) });
    const r = await call(Report.GET, "GET", "/x", { cookie: f.guardianCookie, ...p(f.profileId) });
    expect(r.body.counts.independent).toBe(1);
    expect(r.body.items[0]).toMatchObject({ correct: false, solution: expect.any(Array), answer: expect.anything() });
    expect(r.body.mastery.find((m: { skillId: string }) => m.skillId === "DEC.add")).toBeTruthy();
    expect(Array.isArray(r.body.alerts)).toBe(true);
  });

  it("AC-15: export then delete removes everything", async () => {
    const f = await family();
    const other = await addStudent(f.familyId, "sib@example.test", "Sib");
    await query("UPDATE profile_settings SET sharing_opt_in = true");
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
    await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: await rightAnswer(s.item.itemId) });
    await query("UPDATE auth_sessions SET reauth_at = now() - interval '11 minutes'");
    expect((await call(Export.GET, "GET", "/x?format=csv", { cookie: f.guardianCookie, ...p(f.profileId) })).status).toBe(401);
    await reauth(f.guardianCookie);
    const res = await Export.GET(mkReq("GET", "/x?format=csv", { cookie: f.guardianCookie }), { params: Promise.resolve({ id: f.profileId }) });
    const csv = await res.text();
    expect(csv.split("\r\n")[0]).toBe("enviada_en,fecha_local,habilidad,familia,nivel,correcta,independiente,pistas,etiquetas_de_error,tiempo_activo_ms,enunciado");
    expect(csv).toContain('"DEC.add"');
    const js = await call(Export.GET, "GET", "/x?format=json", { cookie: f.guardianCookie, ...p(f.profileId) });
    expect(js.body.attempts.length).toBe(1);

    expect((await call(Profile.DELETE, "DELETE", "/x", { cookie: f.guardianCookie, ...p(f.profileId), body: { confirmAlias: "wrong" } })).status).toBe(400);
    expect((await call(Profile.DELETE, "DELETE", "/x", { cookie: f.guardianCookie, ...p(f.profileId), body: { confirmAlias: (await query<{ alias: string }>("SELECT alias FROM profiles WHERE id = $1", [f.profileId]))[0]!.alias } })).status).toBe(200);
    for (const t of ["profiles", "sessions", "attempts", "xp_events", "personal_bests", "skill_state", "exercises"])
      expect((await query(`SELECT 1 FROM ${t} WHERE ${t === "profiles" ? "id" : "profile_id"} = $1`, [f.profileId])).length, t).toBe(0);
    expect((await call(Login.POST, "POST", "/x", { body: { email: f.studentEmail, password: PASSWORD } })).status).toBe(401);
    const lb = await call(Leaderboard.GET, "GET", "/x?scope=family", { cookie: other.studentCookie });
    expect(JSON.stringify(lb.body)).not.toMatch(/Kid/);
    const audits = await query<{ action: string; resource_id: string | null }>("SELECT action, resource_id FROM audit_events WHERE action = 'student.deleted'");
    expect(audits).toEqual([{ action: "student.deleted", resource_id: null }]);
  });

  it("reset diagnostic needs recent auth and starts block one again", async () => {
    const f = await family();
    await query("UPDATE auth_sessions SET reauth_at = now() - interval '11 minutes'");
    expect((await call(Reset.POST, "POST", "/x", { cookie: f.guardianCookie, ...p(f.profileId) })).body.error).toBe("reauth_required");
    await reauth(f.guardianCookie);
    expect((await call(Reset.POST, "POST", "/x", { cookie: f.guardianCookie, ...p(f.profileId) })).status).toBe(200);
  });
});

describe("AC-08 fluency", () => {
  const ev = (n: number, o: { correct: boolean; ms: number }) => Array.from({ length: n }, (_, i) => ({
    skillId: "NAT.tables", level: 1 as const, correct: o.correct, independent: true, localDate: "2026-12-01", templateKey: "NAT.tables:product", tags: [], activeMs: o.ms, at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(),
  }));
  it("median is null under 10 samples and ignores fast wrong answers", () => {
    expect(fluency(ev(9, { correct: true, ms: 4000 }))[0]!.median).toBeNull();
    const ten = fluency(ev(10, { correct: true, ms: 4000 }))[0]!.median;
    expect(ten).toBe(4);
    expect(fluency([...ev(10, { correct: true, ms: 4000 }), ...ev(30, { correct: false, ms: 500 })])[0]!.median).toBe(4);
  });
});

describe("retention cron", () => {
  it("requires the secret; purges old detail, keeps aggregates", async () => {
    expect((await Cron(new Request("http://localhost:3000/api/cron/retention"))).status).toBe(401);
    expect((await Cron(new Request("http://localhost:3000/api/cron/retention", { headers: { authorization: "Bearer nope" } }))).status).toBe(401);
    const f = await family();
    const s = await start(f.studentCookie, { mode: "practice", scope: { skillIds: ["DEC.add"] } });
    await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: await rightAnswer(s.item.itemId) });
    await query("UPDATE sessions SET state = 'completed'");
    await query("UPDATE attempts SET submitted_at = now() - interval '13 months'");
    await query("UPDATE exercises SET created_at = now() - interval '13 months'");
    const r = await Cron(new Request("http://localhost:3000/api/cron/retention", { headers: { authorization: "Bearer test-cron-secret" } }));
    expect(r.status).toBe(200);
    expect((await query("SELECT * FROM attempts")).length).toBe(0);
    expect((await query("SELECT * FROM daily_activity")).length).toBe(1);
    expect((await query("SELECT * FROM xp_events")).length).toBe(1);
  });
});
