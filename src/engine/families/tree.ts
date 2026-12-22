import { Q } from "@/math/rational";
import { m, type MathNode } from "@/ui/math/ast";
import { Reject } from "../registry";
import { pasos } from "./helpers";

export type BinOp = "+" | "-" | "*" | "/";
/** Arithmetic expression tree with explicit brackets. */
export type E =
  | { k: "n"; v: Q; as?: "frac" | "dec" }
  | { k: "op"; op: BinOp; a: E; b: E }
  | { k: "par"; x: E }
  | { k: "neg"; x: E }
  | { k: "pow"; b: E; e: number }
  | { k: "sqrt"; x: E };

export const N = (v: Q | number, as?: "frac" | "dec"): E => ({ k: "n", v: v instanceof Q ? v : Q.of(v), as });
export const F = (n: number, d: number): E => ({ k: "n", v: Q.of(n, d), as: "frac" });
export const op = (o: BinOp, a: E, b: E): E => ({ k: "op", op: o, a, b });
export const add = (a: E, b: E) => op("+", a, b);
export const sub = (a: E, b: E) => op("-", a, b);
export const mul = (a: E, b: E) => op("*", a, b);
export const div = (a: E, b: E) => op("/", a, b);
export const par = (x: E): E => ({ k: "par", x });
export const neg = (x: E): E => ({ k: "neg", x });
export const pow = (b: E, e: number): E => ({ k: "pow", b, e });
export const sqrt = (x: E): E => ({ k: "sqrt", x });

function isqrt(n: bigint): bigint | null {
  if (n < 0n) return null;
  let x = BigInt(Math.floor(Math.sqrt(Number(n))));
  while (x * x > n) x--;
  while ((x + 1n) * (x + 1n) <= n) x++;
  return x * x === n ? x : null;
}

export function evalE(e: E): Q {
  switch (e.k) {
    case "n": return e.v;
    case "par": return evalE(e.x);
    case "neg": return evalE(e.x).neg();
    case "pow": return evalE(e.b).pow(e.e);
    case "sqrt": {
      const v = evalE(e.x);
      const a = isqrt(v.n), b = isqrt(v.d);
      if (a === null || b === null) throw new Reject("irrational root");
      return Q.of(a, b);
    }
    case "op": {
      const a = evalE(e.a), b = evalE(e.b);
      if (e.op === "/" && b.isZero()) throw new Reject("division by zero");
      return e.op === "+" ? a.add(b) : e.op === "-" ? a.sub(b) : e.op === "*" ? a.mul(b) : a.div(b);
    }
  }
}

const OPSYM = { "+": "+", "-": "−", "*": "·", "/": ":" } as const;

function leaf(v: Q, as?: "frac" | "dec"): MathNode {
  if (as === "frac" && !v.isInteger()) return m.q(v);
  if (v.isFiniteDecimal()) return m.num(v);
  return m.q(v);
}

/** Render to MathNode. Negative leaves after an operator, and negative bases of powers, get brackets. */
export function render(e: E, first = true): MathNode {
  switch (e.k) {
    case "n": {
      const node = leaf(e.v, e.as);
      return !first && e.v.sign() < 0 ? m.paren(node) : node;
    }
    case "par": return m.paren(render(e.x, true));
    case "neg": return m.row(m.op("−"), render(e.x, false));
    case "pow": {
      const base = e.b.k === "n" && (e.b.v.sign() < 0 || !e.b.v.isInteger()) ? m.paren(leaf(e.b.v, e.b.as)) : render(e.b, true);
      return m.pow(base, m.num(e.e));
    }
    case "sqrt": return m.sqrt(render(e.x, true));
    case "op": return m.row(render(e.a, first), m.op(OPSYM[e.op]), render(e.b, false));
  }
}

/** Fully-bracketed plain arithmetic for the independent checker (powers expanded). */
export function check(e: E): string {
  switch (e.k) {
    case "n": return `(${e.v.n}${e.v.d === 1n ? "" : "/" + e.v.d})`;
    case "par": return `(${check(e.x)})`;
    case "neg": return `(-${check(e.x)})`;
    case "pow": return e.e === 0 ? "(1)" : `(${Array.from({ length: e.e }, () => check(e.b)).join("*")})`;
    case "sqrt": { const v = evalE(e); return `(${v.n}${v.d === 1n ? "" : "/" + v.d})`; }
    case "op": return `(${check(e.a)}${e.op}${check(e.b)})`;
  }
}

/** Plain-text rendering for worked solutions: "−8 + 5 − (−3)". */
export function text(e: E, first = true): string {
  const fmt = (v: Q, as?: "frac" | "dec") => {
    const s = (as === "frac" || !v.isFiniteDecimal()) && !v.isInteger() ? `${v.n < 0n ? "−" : ""}${v.n < 0n ? -v.n : v.n}/${v.d}` : formatDec(v);
    return s;
  };
  switch (e.k) {
    case "n": return !first && e.v.sign() < 0 ? `(${fmt(e.v, e.as)})` : fmt(e.v, e.as);
    case "par": return `(${text(e.x)})`;
    case "neg": return `−${text(e.x, false)}`;
    case "pow": {
      const sup = String(e.e).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join("");
      const b = e.b.k === "n" && (e.b.v.sign() < 0 || !e.b.v.isInteger()) ? `(${fmt(e.b.v, e.b.as)})` : text(e.b);
      return `${b}${sup}`;
    }
    case "sqrt": return `√${text(e.x, false)}`;
    case "op": return `${text(e.a, first)} ${OPSYM[e.op]} ${text(e.b, false)}`;
  }
}

function formatDec(v: Q): string {
  const scale = v.decimalScale() ?? 0;
  const neg = v.n < 0n;
  const abs = neg ? -v.n : v.n;
  const digits = ((abs * 10n ** BigInt(scale)) / v.d).toString().padStart(scale + 1, "0");
  return (neg ? "−" : "") + (scale ? `${digits.slice(0, -scale)},${digits.slice(-scale)}` : digits);
}

/** Step-by-step evaluation following correct precedence: reduce the deepest-first operation each step. */
export function steps(e: E): string[] {
  const out: string[] = [text(e)];
  let cur = e;
  for (let i = 0; i < 12; i++) {
    const next = reduceW(cur);
    if (!next) break;
    cur = next[0];
    out.push(text(cur));
  }
  return out;
}

function isLeaf(e: E) { return e.k === "n"; }
type Why = [E, string];
/** One reduction step, with the school's reason for it. `inPar`: we are inside a bracket, so the bracket is the reason. */
function reduceW(e: E, inPar = false): Why | null {
  switch (e.k) {
    case "n": return null;
    case "par": {
      if (isLeaf(e.x)) return [e.x, "el paréntesis ya está resuelto"];
      const r = reduceW(e.x, true); return r ? [{ k: "par", x: r[0] }, r[1]] : null;
    }
    case "neg": {
      if (isLeaf(e.x)) return [N((e.x as { v: Q }).v.neg(), (e.x as { as?: "frac" | "dec" }).as), "se aplica el signo menos"];
      const r = reduceW(e.x, inPar); return r ? [{ k: "neg", x: r[0] }, r[1]] : null;
    }
    case "pow": case "sqrt": {
      const inner = e.k === "pow" ? e.b : e.x;
      if (isLeaf(inner)) return [N(evalE(e), (inner as { as?: "frac" | "dec" }).as), e.k === "pow" ? "después la potencia" : "después la raíz"];
      const r = reduceW(inner, inPar); if (!r) return null;
      return [e.k === "pow" ? { ...e, b: r[0] } : { ...e, x: r[0] }, r[1]];
    }
    case "op": {
      // reduce non-leaf children first (left before right), respecting the tree's precedence
      if (!isLeaf(e.a)) { const r = reduceW(e.a, inPar); return r ? [{ ...e, a: r[0] }, r[1]] : null; }
      if (!isLeaf(e.b)) { const r = reduceW(e.b, inPar); return r ? [{ ...e, b: r[0] }, r[1]] : null; }
      const as = (e.a as { as?: "frac" | "dec" }).as ?? (e.b as { as?: "frac" | "dec" }).as;
      const why = inPar ? "primero el paréntesis" : e.op === "+" || e.op === "-" ? "sumas y restas de izquierda a derecha" : "multiplicaciones y divisiones de izquierda a derecha";
      return [N(evalE(e), as), why];
    }
  }
}

/** Step-by-step evaluation as "expression → why" lines (first line is the original expression). */
export function stepsWhy(e: E): { lines: (string | [string, string])[]; final: string } {
  const lines: (string | [string, string])[] = [text(e)];
  let cur = e;
  for (let i = 0; i < 12; i++) {
    const r = reduceW(cur);
    if (!r) break;
    cur = r[0];
    lines.push([text(cur), r[1]]);
  }
  return { lines, final: text(isLeaf(cur) ? cur : N(evalE(e), "frac")) };
}

/** Full worked solution in the school's style: annotated steps and a "Resultado:" line. */
export function solucion(e: E): string[] {
  const { lines, final } = stepsWhy(e);
  return pasos(lines, final);
}

/** Build a left-associative chain with correct precedence (· : bind tighter than + −). */
export function chain(first: E, rest: [BinOp, E][]): E {
  // shunting-yard over two precedence levels
  const terms: E[] = [first];
  const addOps: BinOp[] = [];
  for (const [o, x] of rest) {
    if (o === "*" || o === "/") terms[terms.length - 1] = op(o, terms[terms.length - 1]!, x);
    else { addOps.push(o); terms.push(x); }
  }
  return addOps.reduce((acc, o, i) => op(o, acc, terms[i + 1]!), terms[0]!);
}

/** Same chain evaluated strictly left to right (the precedence misconception). */
export function chainLTR(first: E, rest: [BinOp, E][]): Q {
  return rest.reduce((acc, [o, x]) => evalE(op(o, N(acc), x)), evalE(first));
}
