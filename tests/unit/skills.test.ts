import { describe, expect, test } from "vitest";
import { SKILLS, SKILL_BY_ID, UNITS, FIXTURE_FAMILY_SKILL } from "@/curriculum/skills";

describe("skill catalogue", () => {
  test("ids unique and well-formed", () => {
    const ids = SKILLS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SKILLS) expect(s.id).toMatch(/^(NAT|INT|ORD|DIV|POW|FRA|DEC|PAT|APP|COM|ARI)\.[a-z0-9]+$/);
  });
  test("prerequisites exist and graph is acyclic", () => {
    for (const s of SKILLS) for (const p of s.prerequisites) expect(SKILL_BY_ID.has(p), `${s.id} → ${p}`).toBe(true);
    const state = new Map<string, number>();
    const visit = (id: string): void => {
      if (state.get(id) === 2) return;
      if (state.get(id) === 1) throw new Error(`cycle at ${id}`);
      state.set(id, 1);
      SKILL_BY_ID.get(id)!.prerequisites.forEach(visit);
      state.set(id, 2);
    };
    SKILLS.forEach((s) => visit(s.id));
  });
  test("every §4.1 fixture family maps to a skill", () => {
    const families = ["NAT.tables","NAT.mental","NAT.divide","NAT.remainder","INT.order","INT.add","INT.sub","INT.muldiv","ORD.compare","ORD.chain","DIV.factor","DIV.gcdlcm","DIV.three","POW.value","POW.samebase","POW.nested","POW.sign","POW.root","FRA.parts","FRA.equiv","FRA.reduce","FRA.compare","FRA.add","FRA.sub","FRA.mul","FRA.div","FRA.pow","FRA.mixed","FRA.quantity","DEC.place","DEC.zero","DEC.order","DEC.round","DEC.add","DEC.sub","DEC.scale","DEC.mul","DEC.divint","DEC.divdec","DEC.convert","DEC.convert2","DEC.mixed","DEC.estimate","PAT.square","PAT.linear","PAT.rect","COM.error"];
    for (const f of families) {
      const skill = FIXTURE_FAMILY_SKILL[f] ?? f;
      expect(SKILL_BY_ID.has(skill), f).toBe(true);
    }
  });
  test("every unit has skills; decimals are complete", () => {
    for (const u of UNITS) expect(SKILLS.some((s) => s.unit === u.id), u.id).toBe(true);
    expect(SKILLS.filter((s) => s.unit === "DEC").length).toBeGreaterThanOrEqual(14);
    expect(SKILLS.length).toBeGreaterThanOrEqual(75);
  });
  test("word problems and explanations are never timed", () => {
    for (const s of SKILLS.filter((s) => s.unit === "APP" || s.unit === "COM")) expect(s.timed).toBe(false);
    expect(SKILL_BY_ID.get("NAT.remainder")!.timed).toBe(false);
  });
});
