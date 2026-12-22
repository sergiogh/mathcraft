import { createHash } from "node:crypto";
import type { Difficulty } from "./types";
import type { SkillState } from "./adaptive";
import { SKILL_BY_ID } from "@/curriculum/skills";

export type Category = "weak" | "due" | "next" | "strength";
export type Candidate = {
  skillId: string;
  category: Category;
  /** (100 − mastery)/100. */
  gap: number;
  overdueDays: number;
  /** Conceptual errors in the last 5 attempts, normalized: min(count, 2) / 2. */
  errorFreq: number;
  curriculumPriority: number;
  familyId: string;
  level: Difficulty;
  /** On the guardian's refuerzo list and not yet mastered. */
  focus?: boolean;
};

/** Refuerzo: extra priority and the share of every block reserved for focus skills. */
export const FOCUS_BOOST = 0.25;
export const FOCUS_SHARE = 0.3;
export const MIX: Record<Category, number> = { weak: 0.5, due: 0.25, next: 0.15, strength: 0.1 };
const ORDER: Category[] = ["weak", "due", "next", "strength"];

export function priority(c: Candidate): number {
  return 0.45 * c.gap + 0.3 * Math.min(c.overdueDays / 7, 1) + 0.15 * Math.min(c.errorFreq, 1) + 0.1 * c.curriculumPriority + (c.focus ? FOCUS_BOOST : 0);
}

const tieBreak = (seed: string, id: string) => createHash("sha256").update(seed + "|" + id).digest().readUInt32LE(0);

/** Largest-remainder split of n by the category mix, then forced ≥1 due when available. */
function quotas(n: number, avail: Record<Category, number>): Record<Category, number> {
  const raw = ORDER.map((c) => ({ c, x: MIX[c] * n }));
  const q = Object.fromEntries(raw.map(({ c, x }) => [c, Math.floor(x)])) as Record<Category, number>;
  let left = n - ORDER.reduce((s, c) => s + q[c], 0);
  for (const { c } of [...raw].sort((a, b) => (b.x % 1) - (a.x % 1) || ORDER.indexOf(a.c) - ORDER.indexOf(b.c))) {
    if (left <= 0) break;
    q[c]++; left--;
  }
  if (avail.due > 0 && q.due === 0 && n > 0) {
    const donor = ORDER.filter((c) => c !== "due" && q[c] > 0).sort((a, b) => q[b] - q[a])[0];
    if (donor) { q[donor]--; q.due++; }
  }
  // redistribute empty categories in ORDER
  for (const c of ORDER) {
    if (avail[c] === 0 && q[c] > 0) {
      const target = ORDER.find((o) => avail[o] > 0);
      if (target) q[target] += q[c];
      q[c] = 0;
    }
  }
  return q;
}

function pickFrom(list: Candidate[], k: number, seed: string): Candidate[] {
  if (k <= 0 || list.length === 0) return [];
  const sorted = [...list].sort((a, b) => priority(b) - priority(a) || tieBreak(seed, a.skillId) - tieBreak(seed, b.skillId));
  // cycle through candidates; repeated skills get new questions (new seeds) later
  return Array.from({ length: k }, (_, i) => sorted[i % sorted.length]!);
}

/** Reorder so no family appears more than 3 times in a row (counting the recent history). */
function spread(items: Candidate[], recent: string[]): Candidate[] {
  const out: Candidate[] = [];
  const rest = [...items];
  const history = [...recent];
  while (rest.length) {
    const tail = history.slice(-3);
    const blocked = tail.length === 3 && tail.every((f) => f === tail[0]) ? tail[0] : null;
    let idx = rest.findIndex((c) => c.familyId !== blocked);
    if (idx < 0) idx = 0;
    const [c] = rest.splice(idx, 1);
    out.push(c!);
    history.push(c!.familyId);
  }
  return out;
}

export type SelectOpts = { seed: string; recentFamilies: string[]; assignmentSkills?: string[] };

/** §6.4 block selection: category mix, priority within categories, assignment reservation, family spread. */
export function selectBlock(cands: Candidate[], n: number, opts: SelectOpts): Candidate[] {
  if (n <= 0 || cands.length === 0) return [];
  let reserved: Candidate[] = [];
  let pool = cands;
  let remaining = n;
  if (opts.assignmentSkills?.length) {
    const assigned = cands.filter((c) => opts.assignmentSkills!.includes(c.skillId));
    if (assigned.length) {
      const k = Math.ceil(0.6 * n);
      // keep room for one due review
      const hasDue = cands.some((c) => c.category === "due" && !opts.assignmentSkills!.includes(c.skillId));
      reserved = pickFrom(assigned, Math.min(k, hasDue ? n - 1 : n), opts.seed);
      remaining = n - reserved.length;
      pool = cands.filter((c) => !opts.assignmentSkills!.includes(c.skillId));
      if (pool.length === 0) { reserved = pickFrom(assigned, n, opts.seed); remaining = 0; }
    }
  }
  const focus = pool.filter((c) => c.focus);
  if (focus.length && remaining > 0) {
    // keep room for one due review that is not itself a focus skill
    const hasDue = pool.some((c) => c.category === "due" && !c.focus);
    const k = Math.min(Math.ceil(FOCUS_SHARE * n), hasDue ? remaining - 1 : remaining);
    if (k > 0) {
      reserved = [...reserved, ...pickFrom(focus, k, opts.seed + "|focus")];
      remaining -= k;
    }
  }
  const byCat = Object.fromEntries(ORDER.map((c) => [c, pool.filter((x) => x.category === c)])) as Record<Category, Candidate[]>;
  const q = quotas(remaining, Object.fromEntries(ORDER.map((c) => [c, byCat[c].length])) as Record<Category, number>);
  const chosen = [...reserved, ...ORDER.flatMap((c) => pickFrom(byCat[c], q[c], opts.seed))];
  return spread(chosen, opts.recentFamilies);
}

/** A skill is eligible when every prerequisite has evidence and is not in remediation, or when explicitly chosen. */
export function eligibleSkills(states: Map<string, SkillState>, enabled: Set<string>, chosen: string[] = []): string[] {
  const ok = (id: string) => {
    const s = states.get(id);
    return s !== undefined && s.status !== "new" && s.status !== "remediation";
  };
  return [...enabled].filter((id) => {
    const skill = SKILL_BY_ID.get(id);
    if (!skill) return false;
    if (chosen.includes(id)) return true;
    return skill.prerequisites.every((p) => ok(p) || !enabled.has(p));
  });
}
