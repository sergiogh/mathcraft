import "server-only";
import { randomBytes } from "node:crypto";
import type { Queryable } from "../db";
import type { Difficulty, ExercisePrivate } from "@/engine/types";
import { instantiate, toPublic } from "@/engine/registry";
import "@/engine/families";
import { customExercise, type CustomQuestion } from "@/engine/custom";

export const NO_REPEAT_DAYS = 30;
const MAX_TRIES = 20;

/** Generate and store an exercise for a profile, avoiding fingerprints seen in the last 30 days (and those given). */
export async function createExercise(c: Queryable, profileId: string, familyId: string, level: Difficulty, opts: { variant?: string; avoid?: string[]; seed?: string } = {}): Promise<{ id: string; ex: ExercisePrivate }> {
  let ex: ExercisePrivate | null = null;
  for (let i = 0; i < MAX_TRIES; i++) {
    const cand = instantiate(familyId, level, opts.seed && i === 0 ? opts.seed : randomBytes(16).toString("hex"), opts.variant);
    if (opts.avoid?.includes(cand.fingerprint)) { ex ??= cand; continue; }
    const seen = await c.query(`SELECT 1 FROM exercises WHERE profile_id = $1 AND fingerprint = $2 AND created_at > now() - interval '${NO_REPEAT_DAYS} days' LIMIT 1`, [profileId, cand.fingerprint]);
    ex = cand;
    if (!seen.rowCount) break;
  }
  return { id: await store(c, profileId, ex!), ex: ex! };
}

/** Store a guardian-written question as an exercise for a profile. Its answer is frozen with the exercise. */
export async function createCustomExercise(c: Queryable, profileId: string, q: CustomQuestion & { id: string }, seed = randomBytes(16).toString("hex")): Promise<{ id: string; ex: ExercisePrivate }> {
  const ex = customExercise(q, seed);
  return { id: await store(c, profileId, ex), ex };
}

async function store(c: Queryable, profileId: string, e: ExercisePrivate): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO exercises(profile_id, family_key, template_key, template_id, content_version, seed, fingerprint, public_json, private_json, primary_skill_id, difficulty)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [profileId, e.familyId, e.templateKey, e.templateId, e.contentVersion, e.seed, e.fingerprint, toPublic(e), e, e.skillIds[0], e.difficulty]);
  return r.rows[0]!.id;
}

/** Exact repeat within 30 days of an exercise the learner already answered (makes the attempt non-independent). */
export async function isRecentRepeat(c: Queryable, profileId: string, exerciseId: string, fp: string): Promise<boolean> {
  const r = await c.query(
    `SELECT 1 FROM exercises e JOIN session_items si ON si.exercise_id = e.id JOIN attempts a ON a.session_item_id = si.id
     WHERE e.profile_id = $1 AND e.fingerprint = $2 AND e.id <> $3 AND a.submitted_at > now() - interval '${NO_REPEAT_DAYS} days' LIMIT 1`, [profileId, fp, exerciseId]);
  return Boolean(r.rowCount);
}
