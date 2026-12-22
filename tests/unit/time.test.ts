import { describe, expect, test } from "vitest";
import { addDays, localDate, startOfLocalDayUTC, weekStart, daysBetween } from "@/engine/time";

describe("civil dates", () => {
  const TZ = "Europe/Madrid";
  test("23:59 and 00:01 local are different days", () => {
    expect(localDate("2026-12-18T22:59:00Z", TZ)).toBe("2026-12-18");
    expect(localDate("2026-12-18T23:01:00Z", TZ)).toBe("2026-12-19");
  });
  test("DST transitions", () => {
    expect(localDate("2026-03-29T00:59:00Z", TZ)).toBe("2026-03-29");
    expect(localDate("2026-10-24T22:30:00Z", TZ)).toBe("2026-10-25");
    expect(startOfLocalDayUTC("2026-03-29", TZ)).toBe("2026-03-28T23:00:00.000Z");
    expect(startOfLocalDayUTC("2026-03-30", TZ)).toBe("2026-03-29T22:00:00.000Z");
    expect(startOfLocalDayUTC("2026-10-25", TZ)).toBe("2026-10-24T22:00:00.000Z");
    expect(startOfLocalDayUTC("2026-10-26", TZ)).toBe("2026-10-25T23:00:00.000Z");
  });
  test("date arithmetic", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekStart("2026-12-20")).toBe("2026-12-14"); // Sunday → Monday
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(daysBetween("2026-12-14", "2026-12-20")).toBe(6);
  });
  test("other zones", () => {
    expect(localDate("2026-12-18T23:30:00Z", "UTC")).toBe("2026-12-18");
    expect(localDate("2026-12-18T23:30:00Z", "Atlantic/Canary")).toBe("2026-12-18");
  });
});
