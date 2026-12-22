import { expect, test } from "vitest";
import { levelsLine, levelsOf } from "@/ui/exams/levels";

test("results stored before the school rubric (points only) show levels too", () => {
  const old = { A: { points: "7/2", max: "5", pct: 70 }, B: { points: "3/2", max: "3/2", pct: 100 }, C: { points: "0", max: "0", pct: null }, D: { points: "1/4", max: "2", pct: 12.5 } };
  expect(levelsLine(old)).toBe("A 5 · B 8 · D 1");
  expect(levelsOf(old).find((c) => c.k === "A")).toMatchObject({ points80: 56, level: 5, band: "Considerable" });
  expect(levelsOf(old).find((c) => c.k === "C")).toMatchObject({ level: null });
});
