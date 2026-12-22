import { Q } from "@/math/rational";
import { formatQ, formatMoney } from "@/math/format";
import { m, toPlain, type MathNode } from "@/ui/math/ast";
import { rng, type Rng } from "../prng";
import { Reject } from "../registry";
import type { Choice, ErrorSignature, ErrorTag, NumberRequire, NumberSpec, SimpleSpec } from "../types";

export { Q, m, Reject, formatQ, formatMoney, toPlain };
export type { MathNode };

export const q = (n: bigint | number, d: bigint | number = 1n) => Q.of(n, d);
export const dq = (s: string) => Q.parseDecimal(s.replace(",", "."));

export function numSpec(v: Q, require: NumberRequire = "any", unit?: string): NumberSpec {
  return { kind: "number", value: v.toJSON(), require, unit };
}

/** Text for a rational in prompts: decimals with comma, fractions a/b. */
export const t = (x: Q | number | bigint): string => (x instanceof Q ? formatQ(x, x.isFiniteDecimal() ? "decimal" : "fraction") : formatQ(Q.of(x), "decimal"));
/** Plain-arithmetic text for independent checks: "(3/4)". */
export const c = (x: Q | number | bigint): string => {
  const v = x instanceof Q ? x : Q.of(x);
  return `(${v.n}${v.d === 1n ? "" : "/" + v.d})`;
};

/** Build signatures, dropping candidates that are invalid or equal to the answer. */
export function sigs(answer: Q, list: [ErrorTag, Q | null | (() => Q)][], partId?: string): ErrorSignature[] {
  const out: ErrorSignature[] = [];
  const seen = new Set<string>();
  for (const [tag, cand] of list) {
    let v: Q | null;
    try { v = typeof cand === "function" ? cand() : cand; } catch { v = null; }
    if (!v || v.eq(answer)) continue;
    const key = `${tag}|${v}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ tag, candidate: v.toJSON(), partId });
  }
  return out;
}

/** Build a shuffled single-answer choice list from a correct text and distractors (deduplicated). */
export function choices(
  r: Rng,
  correct: { text: string; math?: MathNode },
  distractors: { text: string; math?: MathNode; tag?: ErrorTag }[],
  max = 4,
): { choices: Choice[]; correctId: string; sigs: ErrorSignature[]; spec: SimpleSpec } {
  const seen = new Set([correct.text]);
  const ds = distractors.filter((d) => (seen.has(d.text) ? false : (seen.add(d.text), true))).slice(0, max - 1);
  if (ds.length < 1) throw new Reject("not enough distractors");
  const all = r.shuffle([{ ...correct, ok: true as const }, ...ds.map((d) => ({ ...d, ok: false as const }))]);
  const out: Choice[] = all.map((x, i) => ({ id: `c${i + 1}`, text: x.text, math: x.math ? JSON.stringify(x.math) : undefined }));
  const correctId = out[all.findIndex((x) => x.ok)]!.id;
  const sg: ErrorSignature[] = [];
  all.forEach((x, i) => { if (!x.ok && "tag" in x && x.tag) sg.push({ tag: x.tag, candidate: [out[i]!.id] }); });
  return { choices: out, correctId, sigs: sg, spec: { kind: "choice", choiceIds: [correctId], exactSet: false } };
}

/** Yes/No choice. */
export function yesNo(answer: boolean, labels: [string, string] = ["Sí", "No"]): { choices: Choice[]; spec: SimpleSpec } {
  return { choices: [{ id: "yes", text: labels[0] }, { id: "no", text: labels[1] }], spec: { kind: "choice", choiceIds: [answer ? "yes" : "no"], exactSet: false } };
}

export const plural = (n: number | bigint | Q, one: string, many: string) => (Q.of(1).eq(n instanceof Q ? n : Q.of(n)) ? one : many);

/** Signed integer for display inside expressions: wrap negatives that follow an operator. */
export function signedNode(x: Q | number, first = false): MathNode {
  const v = x instanceof Q ? x : Q.of(x);
  const node = v.isInteger() || v.isFiniteDecimal() ? m.num(v) : m.q(v);
  return !first && v.sign() < 0 ? m.paren(node) : node;
}

/** Random non-zero integer in ±[lo, hi]. */
export function signed(r: Rng, lo: number, hi: number, pNeg = 0.5): number {
  const x = r.int(lo, hi);
  return r.chance(pNeg) ? -x : x;
}

/** Random decimal with given scale and magnitude bounds [lo, hi]. */
export function randDec(r: Rng, scale: number, lo: number, hi: number, exactScale = true): Q {
  for (let i = 0; i < 50; i++) {
    const k = 10 ** scale;
    const v = Q.of(r.int(Math.ceil(lo * k), Math.floor(hi * k)), k);
    if (!exactScale || v.decimalScale() === scale) return v;
  }
  throw new Reject("decimal sampling");
}

export const ops = { "+": "+", "-": "−", "*": "·", "/": ":" } as const;

/** Deterministic RNG derived from params, for shuffling choices inside pure build functions. */
export const seeded = (p: unknown): Rng => rng(JSON.stringify(p, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));

/** Worked solution in the school's solution-key style: "operation → why" per line, then "Resultado: …". */
export function pasos(lines: (string | [string, string])[], resultado: string): string[] {
  return [...lines.map((l) => (typeof l === "string" ? l : `${l[0]} → ${l[1]}`)), `Resultado: ${resultado}`];
}
