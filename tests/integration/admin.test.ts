import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import { withTx } from "@/server/tx";
import { consumeSetupToken } from "@/server/tokens";
import { createSession } from "@/server/auth";
import { pool } from "@/server/db";
import * as Groups from "@app/api/v1/admin/groups/route";
import * as Group from "@app/api/v1/admin/groups/[id]/route";
import * as Tutors from "@app/api/v1/admin/groups/[id]/tutors/route";
import * as TutorLink from "@app/api/v1/admin/tutors/[id]/link/route";
import * as Move from "@app/api/v1/admin/students/[id]/move/route";
import * as Profiles from "@app/api/v1/guardian/profiles/route";
import * as ProfileSettings from "@app/api/v1/guardian/profiles/[id]/settings/route";
import * as Assign from "@app/api/v1/guardian/assignments/route";
import * as Races from "@app/api/v1/races/route";
import { call, resetData, tokenFromLink } from "./helpers";
import { addStudent, family, PASSWORD } from "./factory";

beforeEach(resetData);
afterAll(closePool);

async function admin() {
  const f = await family("admin");
  await query("UPDATE users SET is_admin = true WHERE id = $1", [f.guardianId]);
  return f;
}
/** Accept a tutor's setup link and sign in. */
async function tutorCookie(link: string, email: string) {
  await withTx((c) => consumeSetupToken(c, tokenFromLink(link), PASSWORD));
  const [u] = await query<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
  return createSession(pool(), u!.id, null);
}
const newGroup = (cookie: string, name: string, tutorEmail: string) => call(Groups.POST, "POST", "/x", { cookie, body: { name, tutorEmail } });

describe("super admin", () => {
  it("only the admin sees or changes groups", async () => {
    const f = await family();
    for (const cookie of [f.guardianCookie, f.studentCookie]) {
      expect((await call(Groups.GET, "GET", "/x", { cookie })).status).toBe(403);
      expect((await newGroup(cookie, "3º B", "t@example.test")).status).toBe(403);
    }
    expect((await call(Groups.GET, "GET", "/x")).status).toBe(401);
  });

  it("creates a group with its tutor; the tutor manages only that group", async () => {
    const ad = await admin();
    const r = await newGroup(ad.guardianCookie, "3º B", "tutora.3b@example.test");
    expect(r.status).toBe(200);
    expect(r.body.link).toMatch(/\/setup#/);
    const tutor = await tutorCookie(r.body.link, "tutora.3b@example.test");
    expect((await call(Profiles.GET, "GET", "/x", { cookie: tutor })).body.profiles).toEqual([]);
    const s = await call(Profiles.POST, "POST", "/x", { cookie: tutor, body: { email: "alex@example.test", alias: "Alex" } });
    expect(s.status).toBe(200);
    expect((await call(ProfileSettings.PATCH, "PATCH", "/x", { cookie: tutor, params: { id: ad.profileId }, body: { enabledUnits: [] } })).status).toBe(404);
    expect((await call(Groups.GET, "GET", "/x", { cookie: tutor })).status).toBe(403);
    const list = (await call(Groups.GET, "GET", "/x", { cookie: ad.guardianCookie })).body.groups;
    const g = list.find((x: { name: string }) => x.name === "3º B");
    expect(g).toMatchObject({ id: r.body.groupId, tutors: [{ email: "tutora.3b@example.test", active: true }], students: [{ alias: "Alex" }] });
    expect(list.find((x: { id: string }) => x.id === ad.familyId).students).toMatchObject([{ profileId: ad.profileId }]);
  });

  it("adds a second tutor, issues a fresh link, renames; an email already in use is refused", async () => {
    const ad = await admin();
    const g = (await newGroup(ad.guardianCookie, "4º A", "uno@example.test")).body;
    const t = await call(Tutors.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: g.groupId }, body: { email: "dos@example.test" } });
    expect(t.status).toBe(200);
    expect((await call(Tutors.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: g.groupId }, body: { email: ad.studentEmail } })).body.error).toBe("email_taken");
    expect((await newGroup(ad.guardianCookie, "Otro", "uno@example.test")).body.error).toBe("email_taken");
    const fresh = await call(TutorLink.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: t.body.userId } });
    expect(fresh.body).toMatchObject({ purpose: "setup", link: expect.stringMatching(/\/setup#/) });
    expect((await call(TutorLink.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: ad.studentId } })).status).toBe(404);
    const other = await family("admin2");
    await query("UPDATE users SET is_admin = true WHERE id = $1", [other.guardianId]);
    expect((await call(TutorLink.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: other.guardianId } })).status).toBe(404);
    expect((await call(TutorLink.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: ad.guardianId } })).status).toBe(404);
    expect((await call(Group.PATCH, "PATCH", "/x", { cookie: ad.guardianCookie, params: { id: g.groupId }, body: { name: "4º A · Mates" } })).status).toBe(200);
    expect((await query("SELECT name FROM families WHERE id = $1", [g.groupId]))[0]!.name).toBe("4º A · Mates");
    expect((await call(Group.PATCH, "PATCH", "/x", { cookie: ad.guardianCookie, params: { id: g.groupId }, body: { name: "" } })).status).toBe(400);
  });

  it("moves a student: the new tutor sees them, the old one does not; open tasks and races are cancelled", async () => {
    const ad = await admin();
    const g = (await newGroup(ad.guardianCookie, "5º C", "cinco@example.test")).body;
    const tutor = await tutorCookie(g.link, "cinco@example.test");
    const mate = await addStudent(ad.familyId, "mate@example.test", "Mate");
    await query("UPDATE profile_settings SET sharing_opt_in = true");
    expect((await call(Races.POST, "POST", "/x", { cookie: ad.studentCookie, body: { opponentId: mate.profileId } })).status).toBe(200);
    await call(Assign.POST, "POST", "/x", { cookie: ad.guardianCookie, body: { profileId: ad.profileId, skillIds: ["DEC.add"] } });
    const m = await call(Move.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: ad.profileId }, body: { groupId: g.groupId } });
    expect(m.status).toBe(200);
    expect((await call(Profiles.GET, "GET", "/x", { cookie: tutor })).body.profiles.map((p: { profileId: string }) => p.profileId)).toEqual([ad.profileId]);
    expect((await call(ProfileSettings.PATCH, "PATCH", "/x", { cookie: ad.guardianCookie, params: { id: ad.profileId }, body: { enabledUnits: [] } })).status).toBe(404);
    expect((await query("SELECT state FROM assignments WHERE profile_id = $1", [ad.profileId])).map((r) => r.state)).toEqual(["cancelled"]);
    expect((await query("SELECT state FROM races")).map((r) => r.state)).toEqual(["cancelled"]);
    expect((await query("SELECT family_id FROM users WHERE id = $1", [ad.studentId]))[0]!.family_id).toBe(g.groupId);
    const v = (await call(Races.GET, "GET", "/x", { cookie: ad.studentCookie })).body;
    expect([v.group, v.mates, v.recent]).toEqual(["5º C", [], []]);
  });

  it("moving a practice profile, to an unknown group or to the same group is refused", async () => {
    const ad = await admin();
    const g = (await newGroup(ad.guardianCookie, "6º", "seis@example.test")).body;
    expect((await call(Move.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: ad.profileId }, body: { groupId: "00000000-0000-4000-8000-000000000000" } })).status).toBe(404);
    expect((await call(Move.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: ad.profileId }, body: { groupId: ad.familyId } })).status).toBe(409);
    await query("UPDATE profiles SET sandbox = true WHERE id = $1", [ad.profileId]);
    expect((await call(Move.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: ad.profileId }, body: { groupId: g.groupId } })).status).toBe(404);
  });

  it("creating tutors and moving students need a recent password", async () => {
    const ad = await admin();
    await query("UPDATE auth_sessions SET reauth_at = now() - interval '1 hour'");
    expect((await newGroup(ad.guardianCookie, "7º", "siete@example.test")).body.error).toBe("reauth_required");
    const [f2] = await query<{ id: string }>("INSERT INTO families(name) VALUES ('X') RETURNING id");
    expect((await call(Tutors.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: f2!.id }, body: { email: "x@example.test" } })).body.error).toBe("reauth_required");
    expect((await call(Move.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: ad.profileId }, body: { groupId: f2!.id } })).body.error).toBe("reauth_required");
  });

  it("moving a student abandons an exam left open in the old group", async () => {
    const ad = await admin();
    const g = (await newGroup(ad.guardianCookie, "8º", "ocho@example.test")).body;
    const [s] = await query<{ id: string }>("INSERT INTO sessions(profile_id, mode, state, local_date, timezone_snapshot) VALUES ($1, 'exam', 'in_progress', current_date, 'Europe/Madrid') RETURNING id", [ad.profileId]);
    await call(Move.POST, "POST", "/x", { cookie: ad.guardianCookie, params: { id: ad.profileId }, body: { groupId: g.groupId } });
    expect((await query("SELECT state FROM sessions WHERE id = $1", [s!.id]))[0]!.state).toBe("abandoned");
  });
});
