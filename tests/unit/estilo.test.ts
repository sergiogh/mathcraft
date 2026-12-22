import { describe, expect, test } from "vitest";
import "@/engine/families";
import { families, instantiate } from "@/engine/registry";
import { LESSONS } from "@/engine/lessons";
import { diagnose, feedbackFor } from "@/engine/diagnose";
import { pasos } from "@/engine/families/helpers";

/** School solution-key style: one operation per line with "→ why", a "Resultado:" line, and an "Ojo:" warning after a mistake. */
describe("estilo del solucionario", () => {
  test("pasos() writes 'operation → why' lines and ends with Resultado", () => {
    expect(pasos([["5 − 2 = 3", "primero el paréntesis"], "24 : 4 + 27 − 6"], "27")).toEqual(["5 − 2 = 3 → primero el paréntesis", "24 : 4 + 27 − 6", "Resultado: 27"]);
  });

  test("every lesson has an Ojo line naming the typical mistake", () => {
    for (const l of Object.values(LESSONS)) expect(l.ojo, l.tag).toMatch(/^Ojo: \S.{8,}/);
  });

  test("feedback after a confident misconception carries the Ojo line", () => {
    const g = { correct: false, formOk: true, score: 0, matchedTags: ["CON_FRAC_ADD_DEN"] } as never;
    expect(feedbackFor(g, diagnose(g)).ojo).toBe(LESSONS.CON_FRAC_ADD_DEN.ojo);
  });

  test("every generated worked solution has a Resultado line", () => {
    const bad: string[] = [];
    for (const f of families()) for (const level of f.levels) for (const variant of f.variants) for (let i = 0; i < 5; i++) {
      const e = instantiate(f.id, level, `r${i}`, variant);
      if (!e.workedSolution.some((s) => s.startsWith("Resultado: "))) bad.push(`${f.id} L${level} ${variant}`);
    }
    expect([...new Set(bad)]).toEqual([]);
  });
});
