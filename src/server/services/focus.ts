import "server-only";
import type { Queryable } from "../db";
import { BadRequest } from "../http";
import { SKILL_BY_ID } from "@/curriculum/skills";
import { familiesForSkill } from "@/engine/registry";
import { loadStates } from "./model";
import "@/engine/families";

export const MAX_FOCUS = 30;

/** Skill ids on the refuerzo list. */
export async function focusSkillIds(c: Queryable, profileId: string): Promise<string[]> {
  return (await c.query<{ skill_id: string }>("SELECT skill_id FROM profile_focus WHERE profile_id = $1 ORDER BY skill_id", [profileId])).rows.map((r) => r.skill_id);
}

/** The guardian's view: each focus skill with its status; "superada" once mastered (it then stops being boosted). */
export async function getFocus(c: Queryable, profileId: string) {
  const ids = await focusSkillIds(c, profileId);
  const states = await loadStates(c, profileId);
  return { skills: ids.map((id) => ({ skillId: id, name: SKILL_BY_ID.get(id)?.name ?? id, status: states.get(id)?.status ?? "new", superada: states.get(id)?.status === "mastered" })) };
}

/** Replace the refuerzo list. Unknown skills or skills without exercises are rejected. */
export async function setFocus(c: Queryable, profileId: string, skillIds: string[]) {
  const ids = [...new Set(skillIds)];
  const bad = ids.filter((id) => !SKILL_BY_ID.has(id) || familiesForSkill(id).length === 0);
  if (bad.length) throw new BadRequest("Alguna habilidad no existe.", "unknown_skill");
  if (ids.length > MAX_FOCUS) throw new BadRequest(`Elige como mucho ${MAX_FOCUS} habilidades.`, "too_many");
  await c.query("DELETE FROM profile_focus WHERE profile_id = $1 AND NOT (skill_id = ANY($2::text[]))", [profileId, ids]);
  if (ids.length) await c.query("INSERT INTO profile_focus(profile_id, skill_id) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING", [profileId, ids]);
  return getFocus(c, profileId);
}
