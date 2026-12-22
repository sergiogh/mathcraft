import { describe, expect, test } from "vitest";
import { masteryScore, recentIndependent, updateSkillState, nextReview, globalMastery, initialSkillState, effectiveStatus, type Evidence, type SkillState } from "@/engine/adaptive";

const NOW = "2026-12-18T10:00:00.000Z";
let k = 0;
function ev(o: Partial<Evidence> = {}): Evidence {
  k++;
  return { skillId: "FRA.add", level: 1, correct: true, independent: true, localDate: "2026-12-18", templateKey: k % 2 ? "FRA.add:a" : "FRA.add:b", tags: [], activeMs: 5000, at: new Date(Date.parse(NOW) - k * 1000).toISOString(), ...o };
}
const now = { iso: NOW, localDate: "2026-12-18", tz: "Europe/Madrid" };
const run = (s: SkillState, list: Evidence[]) => updateSkillState(s, list, list[0]!, now);

describe("mastery", () => {
  test("Beta(2,2) smoothing and calibration", () => {
    expect(masteryScore([])).toEqual({ score: 50, calibrating: true });
    const four = [ev(), ev(), ev(), ev()];
    expect(masteryScore(four)).toEqual({ score: 75, calibrating: true });
    expect(masteryScore([...four, ev({ correct: false })]).calibrating).toBe(false);
  });
  test("recentIndependent keeps the last 12 independent attempts within 60 days", () => {
    const list = [...Array.from({ length: 14 }, () => ev()), ev({ independent: false }), ev({ at: "2026-09-01T00:00:00Z" })];
    expect(recentIndependent(list, "FRA.add", 1, NOW)).toHaveLength(12);
  });
});

describe("level changes (AC-07)", () => {
  const ten = (o: (i: number) => Partial<Evidence>) => Array.from({ length: 10 }, (_, i) => ev(o(i)));
  test("9/10 independent over 2 days with 2 variants → level up", () => {
    const list = ten((i) => ({ correct: i !== 4, localDate: i < 5 ? "2026-12-18" : "2026-12-17" }));
    expect(run(initialSkillState("FRA.add"), list).activeLevel).toBe(2);
  });
  test("same but one day only → stays", () => {
    expect(run(initialSkillState("FRA.add"), ten((i) => ({ correct: i !== 4 }))).activeLevel).toBe(1);
  });
  test("same but one variant only → stays", () => {
    expect(run(initialSkillState("FRA.add"), ten((i) => ({ correct: i !== 4, templateKey: "FRA.add:a", localDate: i < 5 ? "2026-12-18" : "2026-12-17" }))).activeLevel).toBe(1);
  });
  test("passing the L3 criterion means mastered", () => {
    const s = { ...initialSkillState("FRA.add"), activeLevel: 3 as const };
    const out = run(s, ten((i) => ({ level: 3, localDate: i < 5 ? "2026-12-18" : "2026-12-17" })));
    expect(out.status).toBe("mastered");
  });
  test("≤ 2 of last 5 correct → downshift and remediation; 4/5 → back up", () => {
    const s = { ...initialSkillState("FRA.add"), activeLevel: 2 as const };
    const down = run(s, Array.from({ length: 5 }, (_, i) => ev({ level: 2, correct: i < 2 })));
    expect(down.activeLevel).toBe(1);
    expect(down.downshiftedFrom).toBe(2);
    expect(down.status).toBe("remediation");
    const up = run(down, Array.from({ length: 5 }, (_, i) => ev({ level: 1, correct: i !== 2 })));
    expect(up.activeLevel).toBe(2);
    expect(up.downshiftedFrom).toBeUndefined();
  });
  test("two equal conceptual tags in the last 5 → remediation even with a high score", () => {
    const list = [ev({ correct: false, tags: ["CON_FRAC_ADD_DEN"] }), ev(), ev(), ev({ correct: false, tags: ["CON_FRAC_ADD_DEN"] }), ...Array.from({ length: 8 }, () => ev())];
    expect(run(initialSkillState("FRA.add"), list).status).toBe("remediation");
  });
  test("assisted attempts never count toward level-up", () => {
    const list = Array.from({ length: 10 }, (_, i) => ev({ independent: false, localDate: i < 5 ? "2026-12-18" : "2026-12-17" }));
    expect(run(initialSkillState("FRA.add"), list).activeLevel).toBe(1);
  });
});

describe("spacing", () => {
  test("intervals 1 → 3 → 7 → 14 → 30, capped", () => {
    let s = initialSkillState("FRA.add");
    const dues: string[] = [];
    let date = "2026-12-01";
    for (let i = 0; i < 6; i++) {
      const r = nextReview(s, ev({ localDate: date }), { iso: `${date}T10:00:00.000Z`, localDate: date, tz: "Europe/Madrid" });
      s = { ...s, intervalStage: r.intervalStage, dueAt: r.dueAt, lastAdvanceDate: date };
      dues.push(r.dueAt);
      date = date.replace(/\d\d$/, (d) => String(Number(d) + 1).padStart(2, "0"));
    }
    expect(dues.slice(0, 5)).toEqual(["2026-12-01T23:00:00.000Z", "2026-12-04T23:00:00.000Z", "2026-12-09T23:00:00.000Z", "2026-12-17T23:00:00.000Z", "2027-01-03T23:00:00.000Z"]);
    expect(s.intervalStage).toBe(5);
  });
  test("never advances twice on the same local day", () => {
    const s = { ...initialSkillState("FRA.add"), intervalStage: 2, lastAdvanceDate: "2026-12-18", dueAt: "2026-12-24T23:00:00.000Z" };
    expect(nextReview(s, ev(), now).intervalStage).toBe(2);
  });
  test("incorrect or assisted → stage 0, retry after 2–4 items, due tomorrow", () => {
    for (const e of [ev({ correct: false }), ev({ independent: false })]) {
      const r = nextReview({ ...initialSkillState("FRA.add"), intervalStage: 3 }, e, now);
      expect(r.intervalStage).toBe(0);
      expect(r.dueAt).toBe("2026-12-18T23:00:00.000Z");
      expect(r.sameSessionRetryAfter).toBeGreaterThanOrEqual(2);
      expect(r.sameSessionRetryAfter).toBeLessThanOrEqual(4);
    }
  });
});

describe("global index and staleness", () => {
  test("coverage reflects calibrated skills only", () => {
    const list = Array.from({ length: 6 }, () => ev());
    const g = globalMastery([{ ...initialSkillState("FRA.add") }, initialSkillState("DEC.add")], list, ["FRA.add", "DEC.add"], NOW);
    expect(g.coverage).toBe(0.5);
    expect(g.index).toBe(80);
  });
  test("no evidence for 60 days → review pending, progress kept", () => {
    const s = { ...initialSkillState("FRA.add"), activeLevel: 2 as const, status: "mastered" as const };
    expect(effectiveStatus(s, [ev({ at: "2026-09-01T00:00:00Z" })], NOW)).toBe("review_due");
    expect(effectiveStatus(s, [ev()], NOW)).toBe("mastered");
  });
});
