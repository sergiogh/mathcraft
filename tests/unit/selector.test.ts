import { describe, expect, test } from "vitest";
import { priority, selectBlock, eligibleSkills, type Candidate } from "@/engine/selector";
import { missionPlan, gradableCount } from "@/engine/mission";
import { DIAGNOSTIC_BLUEPRINT } from "@/engine/diagnostic";
import { medianSeconds, sprintUnlocked, correctPerMinute, isFast } from "@/engine/speed";
import { initialSkillState } from "@/engine/adaptive";
import type { Evidence } from "@/engine/adaptive";
import { SKILL_BY_ID } from "@/curriculum/skills";

const cand = (skillId: string, category: Candidate["category"], o: Partial<Candidate> = {}): Candidate => ({ skillId, category, gap: 0.5, overdueDays: 0, errorFreq: 0, curriculumPriority: 0.5, familyId: skillId, level: 1, ...o });
const pool = [
  ...["FRA.add", "FRA.div", "POW.samebase", "INT.sub"].map((s) => cand(s, "weak")),
  ...["NAT.tables", "NAT.divide"].map((s) => cand(s, "due")),
  ...["DEC.add", "DEC.mul"].map((s) => cand(s, "next")),
  ...["PAT.linear"].map((s) => cand(s, "strength")),
];

describe("priority", () => {
  test("weights 0.45/0.30/0.15/0.10", () => {
    expect(priority(cand("x", "weak", { gap: 1, overdueDays: 14, errorFreq: 1, curriculumPriority: 1 }))).toBeCloseTo(1);
    expect(priority(cand("x", "weak", { gap: 0, overdueDays: 3.5, errorFreq: 0, curriculumPriority: 0 }))).toBeCloseTo(0.15);
  });
});

describe("selectBlock", () => {
  const count = (xs: Candidate[], c: Candidate["category"]) => xs.filter((x) => x.category === c).length;
  test("8 items split 4/2/1/1", () => {
    const b = selectBlock(pool, 8, { seed: "s", recentFamilies: [] });
    expect(b).toHaveLength(8);
    expect([count(b, "weak"), count(b, "due"), count(b, "next"), count(b, "strength")]).toEqual([4, 2, 1, 1]);
  });
  test("empty category is redistributed", () => {
    const b = selectBlock(pool.filter((c) => c.category !== "due"), 8, { seed: "s", recentFamilies: [] });
    expect(b).toHaveLength(8);
    expect(count(b, "due")).toBe(0);
  });
  test("at least one due review when any is due, even in a tiny block", () => {
    expect(count(selectBlock(pool, 2, { seed: "s", recentFamilies: [] }), "due")).toBeGreaterThanOrEqual(1);
  });
  test("assignment reserves ≥ 60%", () => {
    const b = selectBlock(pool, 10, { seed: "s", recentFamilies: [], assignmentSkills: ["DEC.add", "DEC.mul"] });
    expect(b.filter((c) => c.skillId.startsWith("DEC.")).length).toBeGreaterThanOrEqual(6);
    expect(count(b, "due")).toBeGreaterThanOrEqual(1);
  });
  test("never more than 3 consecutive from the same family", () => {
    const single = [cand("FRA.add", "weak"), cand("NAT.tables", "due")];
    const b = selectBlock(single, 8, { seed: "x", recentFamilies: ["FRA.add", "FRA.add"] });
    let run = 2, max = 0, prev = "FRA.add";
    for (const c of b) { run = c.familyId === prev ? run + 1 : 1; prev = c.familyId; max = Math.max(max, run); }
    expect(max).toBeLessThanOrEqual(3);
  });
  test("refuerzo: focus skills get ≥ 30% of a block and a due review still fits", () => {
    const withFocus = pool.map((c) => (c.skillId === "DEC.mul" || c.skillId === "PAT.linear" ? { ...c, focus: true } : c));
    for (const n of [4, 8, 12]) {
      const b = selectBlock(withFocus, n, { seed: "f", recentFamilies: [] });
      expect(b.filter((c) => c.focus).length, `n=${n}`).toBeGreaterThanOrEqual(Math.ceil(0.3 * n));
      expect(count(b, "due"), `n=${n}`).toBeGreaterThanOrEqual(1);
    }
    expect(selectBlock(pool, 8, { seed: "f", recentFamilies: [] }).filter((c) => c.focus).length).toBe(0);
  });
  test("refuerzo raises priority inside a category", () => {
    expect(priority(cand("x", "weak", { focus: true })) - priority(cand("x", "weak"))).toBeCloseTo(0.25);
  });
  test("deterministic per seed", () => {
    expect(selectBlock(pool, 8, { seed: "a", recentFamilies: [] })).toEqual(selectBlock(pool, 8, { seed: "a", recentFamilies: [] }));
  });
});

describe("eligibility", () => {
  test("prerequisites filter skills unless explicitly chosen", () => {
    const states = new Map([["FRA.parts", { ...initialSkillState("FRA.parts"), status: "learning" as const }], ["NAT.tables", { ...initialSkillState("NAT.tables"), status: "learning" as const }]]);
    const all = new Set([...SKILL_BY_ID.keys()]);
    const el = eligibleSkills(states, all);
    expect(el).toContain("FRA.equiv");
    expect(el).not.toContain("FRA.div");
    expect(eligibleSkills(states, all, ["FRA.div"])).toContain("FRA.div");
  });
});

describe("mission plan", () => {
  test("short = 6 gradable questions, opening with cálculo rápido (2/1/2/1)", () => {
    const p = missionPlan("short", 5, false);
    expect(p.map((s) => [s.kind, s.count])).toEqual([["quick", 2], ["warmup", 1], ["workshop", 2], ["review", 1]]);
    expect(gradableCount(p)).toBe(6);
  });
  test("normal has every section; sprint only when unlocked", () => {
    expect(missionPlan("normal", 20, true).map((s) => s.kind)).toEqual(["quick", "warmup", "workshop", "application", "sprint", "review"]);
    expect(missionPlan("normal", 20, false).map((s) => s.kind)).not.toContain("sprint");
    const p = missionPlan("normal", 20, false);
    expect(p.find((s) => s.kind === "warmup")!.count).toBeGreaterThanOrEqual(5);
    expect(p[0]).toMatchObject({ kind: "quick", count: 6 });
  });
  test("an arithmetic skill is 'rápida' with ≥ 10 recent answers, ≥ 90% right and median within target", () => {
    const at = (i: number, correct: boolean, ms: number): Evidence => ({ skillId: "ARI.tables", level: 1, correct, independent: true, localDate: "2026-12-01", templateKey: "ARI.tables:x", tags: [], activeMs: ms, at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() });
    const fast = Array.from({ length: 12 }, (_, i) => at(i, i !== 0, 2500));
    expect(isFast(fast, "ARI.tables", 3)).toBe(true);
    expect(isFast(fast.slice(0, 9), "ARI.tables", 3)).toBe(false);
    expect(isFast(fast.map((e) => ({ ...e, activeMs: 4000 })), "ARI.tables", 3)).toBe(false);
    expect(isFast(fast.map((e, i) => ({ ...e, correct: i > 2 })), "ARI.tables", 3)).toBe(false);
  });
  test("intensive adds application and an exam part", () => {
    const p = missionPlan("intensive", 30, false);
    expect(p.map((s) => s.kind)).toContain("exam_part");
    expect(p.find((s) => s.kind === "application")!.count).toBeGreaterThan(missionPlan("normal", 20, false).find((s) => s.kind === "application")!.count);
  });
});

describe("diagnostic", () => {
  test("24 items with the §6.1 distribution", () => {
    expect(DIAGNOSTIC_BLUEPRINT).toHaveLength(24);
    const by = (u: string[]) => DIAGNOSTIC_BLUEPRINT.filter((i) => u.includes(i.skillId.split(".")[0]!)).length;
    expect([by(["NAT"]), by(["INT", "ORD"]), by(["DIV"]), by(["FRA"]), by(["POW"]), by(["DEC"]), by(["APP"]), by(["PAT"])]).toEqual([3, 3, 3, 4, 3, 5, 2, 1]);
    for (const i of DIAGNOSTIC_BLUEPRINT) expect(SKILL_BY_ID.has(i.skillId)).toBe(true);
  });
});

describe("speed", () => {
  const e = (ms: number, correct = true, independent = true): Evidence => ({ skillId: "NAT.tables", level: 1, correct, independent, localDate: "2026-12-18", templateKey: "NAT.tables:product", tags: [], activeMs: ms, at: "2026-12-18T10:00:00Z" });
  test("median needs 10 independent correct answers; wrong answers are excluded", () => {
    expect(medianSeconds(Array.from({ length: 9 }, () => e(3000)), "NAT.tables", 1)).toBeNull();
    const list = [...Array.from({ length: 10 }, (_, i) => e(2000 + i * 1000)), ...Array.from({ length: 5 }, () => e(500, false))];
    expect(medianSeconds(list, "NAT.tables", 1)).toBe(6.5);
  });
  test("correct per minute over active time", () => {
    expect(correctPerMinute(Array.from({ length: 10 }, () => e(6000)))).toBe(10);
  });
  test("sprint unlock: ≥ 90% in two sessions and ≥ 10 attempts", () => {
    expect(sprintUnlocked([{ sessionId: "a", acc: 0.95, n: 6 }, { sessionId: "b", acc: 0.9, n: 6 }], 12)).toBe(true);
    expect(sprintUnlocked([{ sessionId: "a", acc: 0.95, n: 6 }], 12)).toBe(false);
    expect(sprintUnlocked([{ sessionId: "a", acc: 0.95, n: 6 }, { sessionId: "b", acc: 0.9, n: 6 }], 9)).toBe(false);
  });
});
