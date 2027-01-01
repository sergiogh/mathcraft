import { describe, expect, it } from "vitest";
import { leadLine, resultLabel, timeLeft } from "@/ui/group/race-text";
import { raceOutcome, raceDue, RACE_HOURS, PENDING_HOURS, RACE_WIN_XP, RACE_DRAW_XP, raceBadges } from "@/engine/races";

const H = 3_600_000;

describe("race outcome", () => {
  it("more XP wins and gets the win bonus; the other gets nothing", () => {
    expect(raceOutcome({ id: "a", xp: 40 }, { id: "b", xp: 25 })).toEqual({ winnerId: "a", bonus: { a: RACE_WIN_XP, b: 0 } });
    expect(raceOutcome({ id: "a", xp: 3 }, { id: "b", xp: 9 })).toEqual({ winnerId: "b", bonus: { a: 0, b: RACE_WIN_XP } });
  });
  it("a tie is a draw with a small bonus for both, unless neither practised", () => {
    expect(raceOutcome({ id: "a", xp: 12 }, { id: "b", xp: 12 })).toEqual({ winnerId: null, bonus: { a: RACE_DRAW_XP, b: RACE_DRAW_XP } });
    expect(raceOutcome({ id: "a", xp: 0 }, { id: "b", xp: 0 })).toEqual({ winnerId: null, bonus: { a: 0, b: 0 } });
  });
  it("win bonus is 10, draw bonus 5, races last 24 h and toques expire after 24 h", () => {
    expect([RACE_WIN_XP, RACE_DRAW_XP, RACE_HOURS, PENDING_HOURS]).toEqual([10, 5, 24, 24]);
  });
});

describe("race due", () => {
  const t0 = new Date("2027-01-01T10:00:00Z");
  it("a pending toque expires 24 h after it was given", () => {
    expect(raceDue({ state: "pending", createdAt: t0, endsAt: null }, new Date(t0.getTime() + 23 * H))).toBe(null);
    expect(raceDue({ state: "pending", createdAt: t0, endsAt: null }, new Date(t0.getTime() + 24 * H))).toBe("expired");
  });
  it("an active race finishes at its end time", () => {
    const endsAt = new Date(t0.getTime() + RACE_HOURS * H);
    expect(raceDue({ state: "active", createdAt: t0, endsAt }, new Date(endsAt.getTime() - 1))).toBe(null);
    expect(raceDue({ state: "active", createdAt: t0, endsAt }, endsAt)).toBe("finished");
  });
  it("closed races are never due", () => {
    for (const state of ["declined", "expired", "finished", "cancelled"] as const) expect(raceDue({ state, createdAt: t0, endsAt: null }, new Date(t0.getTime() + 99 * H))).toBe(null);
  });
});

describe("race badges", () => {
  it("a first win earns Rayo, five finished races earn Piloto", () => {
    expect(raceBadges({ wins: 0, finished: 4 })).toEqual([]);
    expect(raceBadges({ wins: 1, finished: 1 })).toEqual(["RACE_WIN"]);
    expect(raceBadges({ wins: 0, finished: 5 })).toEqual(["RACE_5"]);
    expect(raceBadges({ wins: 2, finished: 6 })).toEqual(["RACE_WIN", "RACE_5"]);
  });
});

describe("race text", () => {
  it("says who leads and by how much, and the time left", () => {
    expect(leadLine(12, 7, "Bea")).toBe("Vas ganando por 5 XP. ¡Que no te alcance!");
    expect(leadLine(7, 12, "Bea")).toBe("Bea te saca 5 XP. Una misión y le alcanzas.");
    expect(leadLine(0, 0, "Bea")).toMatch(/Aún no/);
    const now = Date.parse("2027-01-01T10:00:00Z");
    expect(timeLeft("2027-01-01T23:20:00Z", now)).toBe("13 h 20 min");
    expect(timeLeft("2027-01-01T10:45:00Z", now)).toBe("45 min");
    expect(timeLeft("2027-01-01T09:00:00Z", now)).toBe("0 min");
  });
});

describe("race result label", () => {
  it("promises only the bonus that is actually paid", () => {
    expect(resultLabel("won", 5)).toBe("¡Ganaste! +10 XP");
    expect(resultLabel("draw", 8)).toBe("Empate · +5 XP");
    expect(resultLabel("draw", 0)).toBe("Empate");
    expect(resultLabel("lost", 3)).toBe("Esta vez no");
  });
});
