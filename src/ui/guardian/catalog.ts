import "server-only";
import { SKILLS } from "@/curriculum/skills";
import { UNITS } from "@/curriculum/units";
import { familiesForSkill } from "@/engine/registry";
import "@/engine/families";

/** Skills grouped by unit; bankOnly keeps skills that have generated questions. */
export function skillGroups(bankOnly = false) {
  return UNITS.map((u) => ({
    unit: u.name,
    skills: SKILLS.filter((s) => s.unit === u.id && (!bankOnly || familiesForSkill(s.id).length > 0)).map((s) => ({ id: s.id, name: s.name })),
  })).filter((g) => g.skills.length > 0);
}

export const paperHref = (id: string) => `/guardian/papers/${encodeURIComponent(id)}`;
export const shortText = (s: string, n = 70) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
