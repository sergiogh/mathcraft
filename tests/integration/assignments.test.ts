import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import * as GSettings from "@app/api/v1/guardian/profiles/[id]/settings/route";
import * as Assign from "@app/api/v1/guardian/assignments/route";
import * as Sessions from "@app/api/v1/sessions/route";
import * as Finish from "@app/api/v1/sessions/[id]/finish/route";
import { call, resetData } from "./helpers";
import { family } from "./factory";
import { attempt, privateOf, rightAnswer } from "./play";

beforeEach(resetData);
afterAll(closePool);

const assign = async (f: Awaited<ReturnType<typeof family>>, skillIds: string[]) =>
  (await call(Assign.POST, "POST", "/x", { cookie: f.guardianCookie, body: { profileId: f.profileId, skillIds } })).body.id as string;
const startAssigned = (cookie: string, assignmentId: string) =>
  call(Sessions.POST, "POST", "/api/v1/sessions", { cookie, body: { mode: "practice", assignmentId } });

describe("assignments", () => {
  it("an assignment is practised even when its unit is not enabled for the student", async () => {
    const f = await family();
    await call(GSettings.PATCH, "PATCH", "/x", { cookie: f.guardianCookie, params: { id: f.profileId }, body: { enabledUnits: ["FRA"] } });
    const id = await assign(f, ["NAT.tables", "NAT.mental"]);
    const s = await startAssigned(f.studentCookie, id);
    expect(s.status).toBe(200);
    expect((await privateOf(s.body.item.itemId)).skillIds[0]).toMatch(/^NAT\./);
  });

  it("finishing the assigned practice marks the assignment done", async () => {
    const f = await family();
    const id = await assign(f, ["DEC.add"]);
    const s = (await startAssigned(f.studentCookie, id)).body;
    await attempt(f.studentCookie, s.sessionId, { itemId: s.item.itemId, answer: await rightAnswer(s.item.itemId) });
    expect((await call(Finish.POST, "POST", "/x", { cookie: f.studentCookie, params: { id: s.sessionId } })).status).toBe(200);
    expect((await query<{ state: string }>("SELECT state FROM assignments WHERE id = $1", [id]))[0]!.state).toBe("done");
  });

  it("another student's, a closed or an unknown assignment cannot be started", async () => {
    const a = await family("a"), b = await family("b");
    const id = await assign(a, ["DEC.add"]);
    expect((await startAssigned(b.studentCookie, id)).status).toBe(404);
    await query("UPDATE assignments SET state = 'cancelled' WHERE id = $1", [id]);
    expect((await startAssigned(a.studentCookie, id)).status).toBe(409);
    expect((await startAssigned(a.studentCookie, "00000000-0000-4000-8000-000000000000")).status).toBe(404);
  });
});
