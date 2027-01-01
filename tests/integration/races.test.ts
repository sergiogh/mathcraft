import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import * as Races from "@app/api/v1/races/route";
import * as Race from "@app/api/v1/races/[id]/route";
import * as Sandbox from "@app/api/v1/guardian/sandbox/route";
import * as MySettings from "@app/api/v1/me/settings/route";
import * as GSettings from "@app/api/v1/guardian/profiles/[id]/settings/route";
import { call, resetData } from "./helpers";
import { addStudent, family } from "./factory";

beforeEach(resetData);
afterAll(closePool);

let k = 0;
/** A group with three opted-in students. */
async function group() {
  const f = await family();
  const b = await addStudent(f.familyId, `b${++k}@example.test`, `Bea${k}`);
  const c = await addStudent(f.familyId, `c${k}@example.test`, `Ciro${k}`);
  await query("UPDATE profile_settings SET sharing_opt_in = true WHERE profile_id = ANY($1)", [[f.profileId, b.profileId, c.profileId]]);
  return { f, a: { profileId: f.profileId, cookie: f.studentCookie }, b: { profileId: b.profileId, cookie: b.studentCookie }, c: { profileId: c.profileId, cookie: c.studentCookie } };
}
const view = async (cookie: string) => (await call(Races.GET, "GET", "/api/v1/races", { cookie })).body;
const toque = (cookie: string, opponentId: string) => call(Races.POST, "POST", "/api/v1/races", { cookie, body: { opponentId } });
const act = (cookie: string, id: string, action: "accept" | "decline" | "cancel") => call(Race.POST, "POST", "/x", { cookie, params: { id }, body: { action } });
const xp = (profileId: string, points: number, tag: string, at = "now()") =>
  query(`INSERT INTO xp_events(profile_id, event_type, source_id, points, ranking_points, local_date, created_at) VALUES ($1, 'attempt', $2, $3, $3, current_date, ${at})`, [profileId, tag, points]);

describe("toque races", () => {
  it("a toque shows up for both; once accepted the race counts ranking XP earned from then on", async () => {
    const { a, b } = await group();
    await xp(a.profileId, 50, "before");
    const t = await toque(a.cookie, b.profileId);
    expect(t.status).toBe(200);
    expect((await view(a.cookie)).outgoing).toMatchObject([{ id: t.body.id, opponent: { alias: expect.stringMatching(/^Bea/) } }]);
    expect((await view(b.cookie)).incoming).toMatchObject([{ id: t.body.id, opponent: { alias: expect.stringMatching(/^Kid/) } }]);
    expect((await act(b.cookie, t.body.id, "accept")).status).toBe(200);
    await xp(a.profileId, 7, "a1"); await xp(b.profileId, 12, "b1");
    const v = (await view(a.cookie)).active[0];
    expect(v).toMatchObject({ id: t.body.id, myXp: 7, theirXp: 12 });
    expect(Date.parse(v.endsAt) - Date.now()).toBeGreaterThan(23.9 * 3_600_000);
  });

  it("when the time is up the winner gets +10 XP and Rayo, exactly once", async () => {
    const { a, b } = await group();
    const id = (await toque(a.cookie, b.profileId)).body.id;
    await act(b.cookie, id, "accept");
    await query("UPDATE races SET accepted_at = now() - interval '2 hours', ends_at = now() - interval '1 second' WHERE id = $1", [id]);
    await xp(a.profileId, 20, "a1", "now() - interval '1 hour'"); await xp(b.profileId, 5, "b1", "now() - interval '1 hour'");
    await xp(b.profileId, 90, "late");
    const v = await view(b.cookie);
    expect(v.active).toEqual([]);
    expect(v.recent[0]).toMatchObject({ id, state: "finished", myXp: 5, theirXp: 20, result: "lost" });
    await view(a.cookie);
    const bonus = await query<{ profile_id: string; points: number }>("SELECT profile_id, points FROM xp_events WHERE event_type = 'race'");
    expect(bonus).toEqual([{ profile_id: a.profileId, points: 10 }]);
    expect(await query("SELECT badge_code FROM badges WHERE profile_id = $1", [a.profileId])).toEqual([{ badge_code: "RACE_WIN" }]);
    expect((await view(a.cookie)).stats).toMatchObject({ wins: 1, finished: 1 });
  });

  it("a draw gives both +5; race bonuses never count towards another race", async () => {
    const { a, b, c } = await group();
    const id = (await toque(a.cookie, b.profileId)).body.id;
    await act(b.cookie, id, "accept");
    const other = (await toque(c.cookie, a.profileId)).body.id;
    await act(a.cookie, other, "accept");
    await query("UPDATE races SET accepted_at = now() - interval '2 hours', ends_at = now() - interval '1 second' WHERE id = $1", [id]);
    await xp(a.profileId, 8, "a1", "now() - interval '1 hour'"); await xp(b.profileId, 8, "b1", "now() - interval '1 hour'");
    await view(a.cookie);
    expect((await query("SELECT points FROM xp_events WHERE event_type = 'race' ORDER BY profile_id")).map((r) => r.points)).toEqual([5, 5]);
    expect((await view(a.cookie)).active[0]).toMatchObject({ id: other, myXp: 0, theirXp: 0 });
  });

  it("declining, cancelling and an unanswered toque after 24 h close it", async () => {
    const { a, b, c } = await group();
    const d = (await toque(a.cookie, b.profileId)).body.id;
    expect((await act(b.cookie, d, "decline")).status).toBe(200);
    const x = (await toque(a.cookie, c.profileId)).body.id;
    expect((await act(a.cookie, x, "cancel")).status).toBe(200);
    const e = (await toque(b.cookie, c.profileId)).body.id;
    await query("UPDATE races SET created_at = now() - interval '25 hours' WHERE id = $1", [e]);
    expect((await view(c.cookie)).incoming).toEqual([]);
    expect(Object.fromEntries((await query<{ id: string; state: string }>("SELECT id, state FROM races")).map((r) => [r.id, r.state]))).toEqual({ [d]: "declined", [x]: "cancelled", [e]: "expired" });
    expect((await act(c.cookie, e, "accept")).status).toBe(409);
  });

  it("only the other student can accept or decline, only the challenger can cancel", async () => {
    const { a, b, c } = await group();
    const id = (await toque(a.cookie, b.profileId)).body.id;
    expect((await act(a.cookie, id, "accept")).status).toBe(404);
    expect((await act(c.cookie, id, "decline")).status).toBe(404);
    expect((await act(b.cookie, id, "cancel")).status).toBe(404);
  });

  it("one open race per pair, 3 toques a day and 3 open races at once", async () => {
    const { f, a, b } = await group();
    expect((await toque(a.cookie, b.profileId)).status).toBe(200);
    expect((await toque(a.cookie, b.profileId)).body.error).toBe("race_exists");
    expect((await toque(b.cookie, a.profileId)).body.error).toBe("race_exists");
    const more = [];
    for (let i = 0; i < 3; i++) {
      const s = await addStudent(f.familyId, `more${k}.${i}@example.test`, `Más${i}`);
      await query("UPDATE profile_settings SET sharing_opt_in = true WHERE profile_id = $1", [s.profileId]);
      more.push(s);
    }
    expect((await toque(a.cookie, more[0]!.profileId)).status).toBe(200);
    expect((await toque(a.cookie, more[1]!.profileId)).status).toBe(200);
    const fourth = await toque(a.cookie, more[2]!.profileId);
    expect([fourth.status, fourth.body.error]).toEqual([409, "toque_limit"]);
    await query("UPDATE races SET created_at = now() - interval '2 days', state = 'active', accepted_at = now(), ends_at = now() + interval '1 day' WHERE challenger_id = $1", [a.profileId]);
    const busy = await toque(more[2]!.studentCookie, a.profileId);
    expect([busy.status, busy.body.error]).toEqual([409, "too_many_races"]);
    expect((await view(a.cookie)).toquesLeft).toBe(3);
  });

  it("both must share their scores and be in the same group; never yourself or the tutor's practice profile", async () => {
    const { a, b } = await group();
    const other = await family();
    await query("UPDATE profile_settings SET sharing_opt_in = true WHERE profile_id = $1", [other.profileId]);
    expect((await toque(a.cookie, other.profileId)).status).toBe(404);
    expect((await toque(a.cookie, a.profileId)).status).toBe(400);
    await query("UPDATE profile_settings SET sharing_opt_in = false WHERE profile_id = $1", [b.profileId]);
    expect((await toque(a.cookie, b.profileId)).status).toBe(404);
    expect((await view(a.cookie)).mates.map((m: { profileId: string }) => m.profileId)).not.toContain(b.profileId);
    await query("UPDATE profile_settings SET sharing_opt_in = false WHERE profile_id = $1", [a.profileId]);
    const v = await view(a.cookie);
    expect([v.eligible, v.reason, v.mates]).toEqual([false, "sharing_off", []]);
    expect((await toque(a.cookie, b.profileId)).body.error).toBe("sharing_off");
  });

  it("the group ranking switched off disables toques", async () => {
    const { f, a, b } = await group();
    await query("UPDATE families SET ranking_enabled = false WHERE id = $1", [f.familyId]);
    expect((await view(a.cookie)).reason).toBe("ranking_off");
    expect((await toque(a.cookie, b.profileId)).body.error).toBe("ranking_off");
  });

  it("the tutor's practice profile cannot race", async () => {
    const { f, a } = await group();
    await call(Sandbox.POST, "POST", "/x", { cookie: f.guardianCookie });
    const [sb] = await query<{ id: string }>("SELECT id FROM profiles WHERE sandbox");
    await query("UPDATE profile_settings SET sharing_opt_in = true WHERE profile_id = $1", [sb!.id]);
    expect((await toque(a.cookie, sb!.id)).status).toBe(404);
    expect((await call(Races.POST, "POST", "/api/v1/races", { cookie: f.guardianCookie, body: { opponentId: a.profileId } })).status).toBe(403);
  });

  it("stopping sharing, or the tutor switching the ranking off, cancels open races so no scores stay visible", async () => {
    const { f, a, b, c } = await group();
    const ab = (await toque(a.cookie, b.profileId)).body.id;
    await act(b.cookie, ab, "accept");
    const ac = (await toque(a.cookie, c.profileId)).body.id;
    await call(MySettings.PATCH, "PATCH", "/x", { cookie: b.cookie, body: { sharingOptIn: false } });
    const v = await view(a.cookie);
    expect(v.active).toEqual([]);
    expect(v.outgoing.map((t: { id: string }) => t.id)).toEqual([ac]);
    await call(GSettings.PATCH, "PATCH", "/x", { cookie: f.guardianCookie, params: { id: a.profileId }, body: { rankingEnabled: false } });
    const w = await view(c.cookie);
    expect([w.incoming, w.active, w.outgoing]).toEqual([[], [], []]);
    expect(Object.fromEntries((await query<{ id: string; state: string }>("SELECT id, state FROM races")).map((r) => [r.id, r.state]))).toEqual({ [ab]: "cancelled", [ac]: "cancelled" });
    expect(await query("SELECT 1 FROM xp_events WHERE event_type = 'race'")).toEqual([]);
  });

  it("the race bonus is dated on the day the race ended, not the day it was settled", async () => {
    const { a, b } = await group();
    const id = (await toque(a.cookie, b.profileId)).body.id;
    await act(b.cookie, id, "accept");
    await query("UPDATE races SET accepted_at = now() - interval '3 days', ends_at = now() - interval '2 days' WHERE id = $1", [id]);
    await xp(a.profileId, 9, "a1", "now() - interval '2 days 1 hour'");
    await view(a.cookie);
    const [bonus] = await query<{ d: string }>("SELECT local_date::text d FROM xp_events WHERE event_type = 'race'");
    const [end] = await query<{ d: string }>("SELECT (ends_at AT TIME ZONE 'Europe/Madrid')::date::text d FROM races WHERE id = $1", [id]);
    expect(bonus!.d).toBe(end!.d);
  });
});
