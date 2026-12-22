import { describe, expect, test } from "vitest";
import { computeStreak, freezeToApply, type Day } from "@/engine/streak";
import { xpForAttempt, xpForSprint, rankingXpAllowance, levelFromXp, rankFor, sprintScore, XP_DAILY_RANKING_CAP } from "@/engine/xp";
import { evaluateBadges } from "@/engine/badges";
import { rankSprint, rankXp } from "@/engine/leaderboard";

const d = (localDate: string, completedMissions = 1, freezeUsed = false): Day => ({ localDate, completedMissions, freezeUsed });

describe("streak (AC-10)", () => {
  test("consecutive civil days", () => {
    const s = computeStreak([d("2026-12-15"), d("2026-12-16"), d("2026-12-17"), d("2026-12-18")], "2026-12-18");
    expect(s.current).toBe(4);
    expect(s.best).toBe(4);
  });
  test("today not done yet keeps yesterday's streak alive", () => {
    expect(computeStreak([d("2026-12-16"), d("2026-12-17")], "2026-12-18").current).toBe(2);
  });
  test("a gap breaks the streak; best is kept", () => {
    const s = computeStreak([d("2026-12-10"), d("2026-12-11"), d("2026-12-12"), d("2026-12-15")], "2026-12-15");
    expect(s.current).toBe(1);
    expect(s.best).toBe(3);
  });
  test("a day with activity but no mission does not count", () => {
    expect(computeStreak([d("2026-12-17", 0), d("2026-12-18")], "2026-12-18").current).toBe(1);
  });
  test("a freeze earned by 4 study days in a Mon–Sun week covers one missing day", () => {
    // Mon 14 .. Thu 17 studied, Fri 18 missed, Sat 19 today
    const days = [d("2026-12-14"), d("2026-12-15"), d("2026-12-16"), d("2026-12-17")];
    expect(computeStreak(days, "2026-12-19").freezesAvailable).toBe(1);
    expect(freezeToApply(days, "2026-12-19")).toBe("2026-12-18");
    const covered = [...days, d("2026-12-18", 0, true), d("2026-12-19")];
    const s = computeStreak(covered, "2026-12-19");
    expect(s.current).toBe(6);
    expect(s.freezesAvailable).toBe(0);
  });
  test("no freeze without 4 study days in a week; never two missing days", () => {
    expect(freezeToApply([d("2026-12-16"), d("2026-12-17")], "2026-12-19")).toBeNull();
    expect(freezeToApply([d("2026-12-14"), d("2026-12-15"), d("2026-12-16"), d("2026-12-17")], "2026-12-20")).toBeNull();
  });
  test("consistency over the last 30 days", () => {
    expect(computeStreak([d("2026-12-18"), d("2026-12-01"), d("2026-11-01")], "2026-12-18").consistency30).toBeCloseTo(2 / 30);
  });
});

describe("XP", () => {
  test("values per §7", () => {
    expect(xpForAttempt({ correct: true, independent: true, level: 1, guided: false })).toEqual([{ type: "answer", points: 10 }]);
    expect(xpForAttempt({ correct: true, independent: true, level: 3, guided: false })).toEqual([{ type: "answer", points: 15 }]);
    expect(xpForAttempt({ correct: true, independent: true, level: 2, guided: false, recovery: true })).toEqual([{ type: "answer", points: 10 }, { type: "recovery", points: 5 }]);
    expect(xpForAttempt({ correct: true, independent: false, level: 2, guided: true })).toEqual([{ type: "guided", points: 2 }]);
    expect(xpForAttempt({ correct: true, independent: false, level: 2, guided: true, instanceGuidedAwarded: true })).toEqual([]);
    expect(xpForAttempt({ correct: false, independent: true, level: 2, guided: false })).toEqual([]);
  });
  test("sprint XP = 2 × net, capped at 50", () => {
    expect(xpForSprint(16)).toBe(32);
    expect(xpForSprint(40)).toBe(50);
    expect(xpForSprint(-3)).toBe(0);
  });
  test("ranking XP is capped at 300 per day", () => {
    expect(XP_DAILY_RANKING_CAP).toBe(300);
    expect(rankingXpAllowance(290, 15)).toBe(10);
    expect(rankingXpAllowance(300, 15)).toBe(0);
  });
  test("level and rank", () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(249)).toBe(1);
    expect(levelFromXp(250)).toBe(2);
    expect(rankFor(1).minLevel).toBe(1);
    expect(rankFor(12).minLevel).toBe(10);
  });
});

describe("sprint score (AC-09)", () => {
  test("18 correct + 2 wrong → 16, 90%, valid record", () => {
    expect(sprintScore(18, 2)).toEqual({ score: 16, accuracy: 0.9, validRecord: true });
  });
  test("record requires ≥ 5 answers and ≥ 80% accuracy", () => {
    expect(sprintScore(4, 0).validRecord).toBe(false);
    expect(sprintScore(8, 3).validRecord).toBe(false);
    expect(sprintScore(0, 0)).toEqual({ score: 0, accuracy: null, validRecord: false });
    expect(sprintScore(2, 9).score).toBe(0);
  });
});

describe("badges", () => {
  const base = { fractionCorrectByDate: {}, checkedProblems: 0, recoveredConcepts: 0, sprints: [], speedups: [] };
  test("deterministic criteria", () => {
    expect(evaluateBadges({ ...base, fractionCorrectByDate: { "2026-12-17": 5, "2026-12-18": 5 } })).toEqual(["FRAC_10_2DAYS"]);
    expect(evaluateBadges({ ...base, fractionCorrectByDate: { "2026-12-18": 12 } })).toEqual([]);
    expect(evaluateBadges({ ...base, checkedProblems: 5, recoveredConcepts: 3 })).toEqual(["CHECKED_5_PROBLEMS", "RECOVERED_3"]);
    expect(evaluateBadges({ ...base, sprints: [{ correct: 20, wrong: 2 }] })).toEqual(["SPRINT_20_90"]);
    expect(evaluateBadges({ ...base, sprints: [{ correct: 20, wrong: 3 }] })).toEqual([]);
    expect(evaluateBadges({ ...base, speedups: [{ before: 10, after: 8.4, nBefore: 10, nAfter: 10, accAfter: 0.92 }] })).toEqual(["SPEEDUP_15"]);
    expect(evaluateBadges({ ...base, speedups: [{ before: 10, after: 8.4, nBefore: 9, nAfter: 10, accAfter: 0.92 }] })).toEqual([]);
  });
});

describe("leaderboard ordering (AC-14)", () => {
  test("sprint: higher net score first; ties → more correct, fewer wrong, earlier finish", () => {
    const r = rankSprint([
      { alias: "b", correct: 15, wrong: 1, finishedAt: "2026-12-18T10:00:00Z" },
      { alias: "a", correct: 15, wrong: 1, finishedAt: "2026-12-18T09:00:00Z" },
      { alias: "c", correct: 15, wrong: 0, finishedAt: "2026-12-18T11:00:00Z" },
      { alias: "d", correct: 16, wrong: 3, finishedAt: "2026-12-18T11:00:00Z" },
    ]);
    expect(r.map((x) => x.alias)).toEqual(["c", "a", "b", "d"]);
  });
  test("equal XP shares the rank, ordered by alias", () => {
    expect(rankXp([{ alias: "zed", xp: 100 }, { alias: "amy", xp: 100 }, { alias: "bo", xp: 50 }])).toEqual([
      { alias: "amy", xp: 100, rank: 1 }, { alias: "zed", xp: 100, rank: 1 }, { alias: "bo", xp: 50, rank: 3 },
    ]);
  });
});
