import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import * as Focus from "@app/api/v1/guardian/profiles/[id]/focus/route";
import * as Sandbox from "@app/api/v1/guardian/sandbox/route";
import { call, resetData } from "./helpers";
import { family } from "./factory";
import { start } from "./play";

beforeEach(resetData);
afterAll(closePool);

const put = (cookie: string, id: string, skillIds: string[]) => call(Focus.PUT, "PUT", "/x", { cookie, params: { id }, body: { skillIds } });

describe("refuerzo list", () => {
  it("guardian saves, reads and replaces the list", async () => {
    const f = await family();
    const r = await put(f.guardianCookie, f.profileId, ["FRA.add", "FRA.div", "POW.samebase"]);
    expect(r.status).toBe(200);
    expect(r.body.skills.map((s: { skillId: string }) => s.skillId)).toEqual(["FRA.add", "FRA.div", "POW.samebase"]);
    expect((await put(f.guardianCookie, f.profileId, ["FRA.add"])).body.skills).toHaveLength(1);
    const g = await call(Focus.GET, "GET", "/x", { cookie: f.guardianCookie, params: { id: f.profileId } });
    expect(g.body.skills[0]).toMatchObject({ skillId: "FRA.add", superada: false });
  });

  it("unknown skills are rejected; students, other families and the sandbox cannot touch it", async () => {
    const f = await family(), other = await family();
    expect((await put(f.guardianCookie, f.profileId, ["NOPE.x"])).status).toBe(400);
    expect((await put(f.studentCookie, f.profileId, ["FRA.add"])).status).toBe(403);
    expect((await put(other.guardianCookie, f.profileId, ["FRA.add"])).status).toBe(404);
    const sb = await call(Sandbox.POST, "POST", "/x", { cookie: f.guardianCookie });
    expect((await put(f.guardianCookie, sb.body.profileId, ["FRA.add"])).status).toBe(404);
    expect(await query("SELECT * FROM profile_focus")).toHaveLength(0);
  });

  it("the next mission gives at least 30% of its main blocks to focus skills", async () => {
    const f = await family();
    await put(f.guardianCookie, f.profileId, ["FRA.div", "POW.nested"]);
    const s = await start(f.studentCookie, { mode: "mission", missionMode: "normal", minutes: 20 });
    const [row] = await query<{ config_json: { queue: { kind: string; skillId: string }[] } }>("SELECT config_json FROM sessions WHERE id = $1", [s.sessionId]);
    const main = row!.config_json.queue.filter((q) => q.kind !== "warmup" && q.kind !== "review" && q.kind !== "application");
    const focus = main.filter((q) => ["FRA.div", "POW.nested"].includes(q.skillId));
    expect(focus.length).toBeGreaterThanOrEqual(Math.ceil(0.3 * main.length) - 1);
    expect(focus.length).toBeGreaterThan(0);
  });

  it("every mission opens with cálculo rápido items", async () => {
    const f = await family();
    const s = await start(f.studentCookie, { mode: "mission", missionMode: "normal", minutes: 20 });
    const [row] = await query<{ config_json: { queue: { kind: string; skillId: string }[] } }>("SELECT config_json FROM sessions WHERE id = $1", [s.sessionId]);
    const q = row!.config_json.queue;
    const quick = q.filter((x) => x.kind === "quick");
    expect(quick.length).toBe(6);
    expect(q.slice(0, 6)).toEqual(quick);
    expect(quick.every((x) => x.skillId.startsWith("ARI."))).toBe(true);
  });

  it("deleting the student removes the list", async () => {
    const f = await family();
    await put(f.guardianCookie, f.profileId, ["FRA.add"]);
    await query("DELETE FROM profiles WHERE id = $1", [f.profileId]);
    expect(await query("SELECT * FROM profile_focus")).toHaveLength(0);
  });
});

import { pool } from "@/server/db";
import { progress } from "@/server/services/progress";
describe("records", () => {
  it("only the current version of a challenge is listed", async () => {
    const f = await family();
    for (const v of [1, 2]) await query("INSERT INTO personal_bests(profile_id, challenge_id, challenge_version, duration, score, correct_count, wrong_count) VALUES ($1, 'tables', $2, 60, $3, 5, 0)", [f.profileId, v, 10 * v]);
    const r = await progress(pool(), f.profileId, "Europe/Madrid");
    expect(r.records.filter((x: { challengeId: string }) => x.challengeId === "tables").map((x: { score: number }) => x.score)).toEqual([20]);
  });
});
