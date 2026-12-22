import { createHash } from "node:crypto";
import { rng, type Rng } from "./prng";
import { SKILL_BY_ID, CATALOG_VERSION } from "@/curriculum/skills";
import { hintLadder } from "./hints";
import type { Visual, AnswerSpec, Choice, Difficulty, ErrorSignature, ExercisePrivate, ExercisePublic, Interaction, OrderItem, PublicPart, StepSpecPart } from "./types";
import type { MathNode } from "@/ui/math/ast";

/** Thrown by a generator to request a retry with a derived seed. */
export class Reject extends Error {}
export class GenerationError extends Error {}

export type GeneratedPart = PublicPart & { spec: StepSpecPart["spec"]; carry?: StepSpecPart["carry"] };

export type Generated = {
  prompt: string;
  math?: MathNode;
  choices?: Choice[];
  items?: OrderItem[];
  /** For interaction 'steps'. When present, answer is derived from parts. */
  parts?: GeneratedPart[];
  interaction: Interaction;
  unit?: string;
  answerFormat?: string;
  answer?: AnswerSpec;
  hints: string[];
  workedSolution: string[];
  errorSignatures: ErrorSignature[];
  params: Record<string, unknown>;
  estimatedSeconds: number;
  /** Overrides family skillIds (e.g. COM.error built on a FRA chain). */
  skillIds?: string[];
  visual?: Visual;
};

export interface Family {
  id: string;
  skillIds: string[];
  levels: Difficulty[];
  variants: string[];
  /** Minimum distinct fingerprints expected over 1000 seeds (small parameter spaces). */
  minDistinct?: number;
  generate(r: Rng, level: Difficulty, variant: string): Generated;
  /** Deterministic build from explicit params (fixtures, remediation with chosen numbers). */
  build?(params: Record<string, unknown>, level: Difficulty, variant: string): Generated;
}

/** Define a family as sample (random params) + build (pure function of params). */
export function defineFamily<P extends Record<string, unknown>>(f: {
  id: string; skillIds: string[]; levels: Difficulty[]; variants: string[]; minDistinct?: number;
  sample(r: Rng, level: Difficulty, variant: string): P;
  build(p: P, level: Difficulty, variant: string): Generated;
}): Family {
  const fam: Family = {
    id: f.id, skillIds: f.skillIds, levels: f.levels, variants: f.variants, minDistinct: f.minDistinct,
    generate: (r, level, variant) => f.build(f.sample(r, level, variant), level, variant),
    build: (p, level, variant) => f.build(p as P, level, variant),
  };
  register(fam);
  return fam;
}

const REGISTRY = new Map<string, Family>();

export function register(f: Family): void {
  if (REGISTRY.has(f.id)) return;
  REGISTRY.set(f.id, f);
}
export const families = (): Family[] => [...REGISTRY.values()];
export const getFamily = (id: string): Family | undefined => REGISTRY.get(id);
export const familiesForSkill = (skillId: string): Family[] => families().filter((f) => f.skillIds[0] === skillId);

function canonical(x: unknown): string {
  if (typeof x === "bigint") return `${x}n`;
  if (Array.isArray(x)) return `[${x.map(canonical).join(",")}]`;
  if (x && typeof x === "object") {
    if ("n" in x && "d" in x && typeof (x as { n: unknown }).n === "bigint") return `Q(${(x as { n: bigint }).n}/${(x as { d: bigint }).d})`;
    return `{${Object.keys(x).sort().map((k) => `${k}:${canonical((x as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(x);
}

export function fingerprint(templateId: string, params: Record<string, unknown>): string {
  return createHash("sha256").update(templateId + "|" + canonical(params)).digest("hex").slice(0, 32);
}

const MAX_RETRIES = 20;

/** Deterministically instantiate an exercise from a family, level and seed. */
export function instantiate(familyId: string, level: Difficulty, seed: string, variant?: string): ExercisePrivate {
  const fam = REGISTRY.get(familyId);
  if (!fam) throw new GenerationError(`unknown family ${familyId}`);
  const lvl = fam.levels.includes(level) ? level : fam.levels.reduce((best, l) => (Math.abs(l - level) < Math.abs(best - level) ? l : best));
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const s = attempt === 0 ? seed : `${seed}#${attempt}`;
    const r = rng(s);
    const v = variant && fam.variants.includes(variant) ? variant : r.pick(fam.variants);
    try {
      const g = fam.generate(r, lvl, v);
      const templateId = `${fam.id}:${v}`;
      const skillIds = g.skillIds ?? fam.skillIds;
      const answer: AnswerSpec = g.parts
        ? { kind: "steps", parts: g.parts.map((p) => ({ id: p.id, spec: p.spec, points: p.points, carry: p.carry })) }
        : g.answer!;
      if (!answer) throw new GenerationError(`${fam.id} produced no answer`);
      const parts: PublicPart[] | undefined = g.parts?.map(({ spec: _spec, carry: _carry, ...pub }) => pub);
      const timed = skillIds.every((id) => SKILL_BY_ID.get(id)?.timed ?? false) && g.interaction !== "steps";
      return {
        instanceId: createHash("sha256").update("inst|" + s + "|" + fam.id).digest("hex").slice(0, 24),
        templateId: createHash("sha256").update("tpl|" + templateId).digest("hex").slice(0, 12),
        templateKey: templateId,
        familyId: fam.id,
        contentVersion: CATALOG_VERSION,
        skillIds,
        difficulty: lvl,
        prompt: g.prompt,
        math: g.math ? JSON.stringify(g.math) : undefined,
        choices: g.choices,
        items: g.items,
        parts,
        interaction: g.interaction,
        unit: g.unit,
        answerFormat: g.answerFormat,
        visual: g.visual,
        hintCount: hintLadder({ ...g, familyId: fam.id, answer }).length,
        estimatedSeconds: g.estimatedSeconds,
        timed,
        seed: s,
        params: g.params,
        answer,
        workedSolution: g.workedSolution,
        hints: g.hints,
        errorSignatures: g.errorSignatures,
        fingerprint: fingerprint(templateId, { level: lvl, ...g.params }),
      };
    } catch (e) {
      if (e instanceof Reject) continue;
      throw e;
    }
  }
  throw new GenerationError(`${familyId} L${level}: generation failed after ${MAX_RETRIES} retries`);
}

const PUBLIC_KEYS: (keyof ExercisePublic)[] = [
  "instanceId", "templateId", "familyId", "contentVersion", "skillIds", "difficulty", "prompt", "math", "choices", "items", "parts",
  "interaction", "unit", "hintCount", "estimatedSeconds", "timed", "answerFormat", "visual",
];

/** Strip every private field. Allow-list, not deny-list. */
export function toPublic(e: ExercisePrivate): ExercisePublic {
  const out: Record<string, unknown> = {};
  for (const k of PUBLIC_KEYS) if (e[k] !== undefined) out[k] = e[k];
  return out as ExercisePublic;
}
