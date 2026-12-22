import { Q } from "./rational";

/** Polynomial in n, coefficients [c0, c1, c2, ...]. */
type Poly = Q[];
export type PolyResult = { ok: true; coeffs: Q[] } | { ok: false; reason: "invalid" | "unknown_variable" | "degree" | "too_long" };

const MAX_LEN = 60;
const MAX_INTERNAL_DEGREE = 6;

const trim = (p: Poly): Poly => {
  const c = [...p];
  while (c.length > 1 && c[c.length - 1]!.isZero()) c.pop();
  return c;
};
const padd = (a: Poly, b: Poly): Poly => {
  const out: Poly = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) out.push((a[i] ?? Q.ZERO).add(b[i] ?? Q.ZERO));
  return trim(out);
};
const pneg = (a: Poly): Poly => a.map((c) => c.neg());
const pmul = (a: Poly, b: Poly): Poly => {
  const out: Poly = Array.from({ length: a.length + b.length - 1 }, () => Q.ZERO);
  a.forEach((x, i) => b.forEach((y, j) => { out[i + j] = out[i + j]!.add(x.mul(y)); }));
  if (trim(out).length - 1 > MAX_INTERNAL_DEGREE) throw new ParseErr("degree");
  return trim(out);
};

class ParseErr extends Error {
  constructor(public reason: "invalid" | "unknown_variable" | "degree") { super(reason); }
}

type Tok = { k: "num"; v: Q } | { k: "n" } | { k: "op"; v: "+" | "-" | "*" | "/" | "^" | "(" | ")" };

const SUP: Record<string, string> = { "²": "2", "³": "3", "⁴": "4" };

function lex(s: string): Tok[] {
  const src = s.replace(/[−–]/g, "-").replace(/[×·x]/g, "*").replace(/[÷:]/g, "/").replace(/[²³⁴]/g, (c) => "^" + SUP[c]);
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (c === " ") { i++; continue; }
    if (/[0-9.,]/.test(c)) {
      const m = /^\d*(?:[.,]\d+)?/.exec(src.slice(i))!;
      if (!m[0] || m[0] === "." || m[0] === ",") throw new ParseErr("invalid");
      out.push({ k: "num", v: Q.parseDecimal(m[0].replace(",", ".")) });
      i += m[0].length;
      continue;
    }
    if (c === "n" || c === "N") { out.push({ k: "n" }); i++; continue; }
    if ("+-*/^()".includes(c)) { out.push({ k: "op", v: c as "+" }); i++; continue; }
    if (/[a-z]/i.test(c)) throw new ParseErr("unknown_variable");
    throw new ParseErr("invalid");
  }
  return out;
}

/**
 * Grammar (recursive descent, no eval):
 *   expr   := term (('+'|'-') term)*
 *   term   := unary (('*'|'/') unary | implicit-factor)*
 *   unary  := '-' unary | power
 *   power  := atom ('^' integer)?
 *   atom   := number | 'n' | '(' expr ')'
 * Division only by non-zero constants.
 */
function parse(tokens: Tok[]): Poly {
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (v: string) => { const t = peek(); return t?.k === "op" && t.v === v; };
  const expect = (v: string) => { if (!isOp(v)) throw new ParseErr("invalid"); pos++; };

  const atom = (): Poly => {
    const t = peek();
    if (!t) throw new ParseErr("invalid");
    if (t.k === "num") { pos++; return [t.v]; }
    if (t.k === "n") { pos++; return [Q.ZERO, Q.ONE]; }
    if (t.v === "(") { pos++; const e = expr(); expect(")"); return e; }
    throw new ParseErr("invalid");
  };
  const power = (): Poly => {
    const base = atom();
    if (isOp("^")) {
      pos++;
      const t = peek();
      if (t?.k !== "num" || !t.v.isInteger() || t.v.n < 0n || t.v.n > 6n) throw new ParseErr("invalid");
      pos++;
      let r: Poly = [Q.ONE];
      for (let i = 0n; i < t.v.n; i++) r = pmul(r, base);
      return r;
    }
    return base;
  };
  const unary = (): Poly => {
    if (isOp("-")) { pos++; return pneg(unary()); }
    if (isOp("+")) { pos++; return unary(); }
    return power();
  };
  const startsFactor = () => { const t = peek(); return t !== undefined && (t.k === "n" || t.k === "num" || (t.k === "op" && t.v === "(")); };
  const term = (): Poly => {
    let acc = unary();
    for (;;) {
      if (isOp("*")) { pos++; acc = pmul(acc, unary()); }
      else if (isOp("/")) {
        pos++;
        const d = trim(unary());
        if (d.length !== 1 || d[0]!.isZero()) throw new ParseErr("invalid");
        acc = acc.map((c) => c.div(d[0]!));
      } else if (startsFactor()) acc = pmul(acc, power());
      else return acc;
    }
  };
  const expr = (): Poly => {
    let acc = term();
    for (;;) {
      if (isOp("+")) { pos++; acc = padd(acc, term()); }
      else if (isOp("-")) { pos++; acc = padd(acc, pneg(term())); }
      else return acc;
    }
  };
  const result = expr();
  if (pos !== tokens.length) throw new ParseErr("invalid");
  return trim(result);
}

/** Parse an expression in the variable n into exact polynomial coefficients (length maxDegree+1). */
export function parsePolyN(s: string, maxDegree: 0 | 1 | 2, maxLen = MAX_LEN): PolyResult {
  if (typeof s !== "string") return { ok: false, reason: "invalid" };
  if (s.length > maxLen) return { ok: false, reason: "too_long" };
  try {
    const toks = lex(s.trim());
    if (toks.length === 0) return { ok: false, reason: "invalid" };
    const p = parse(toks);
    if (p.length - 1 > maxDegree) return { ok: false, reason: "degree" };
    const coeffs = Array.from({ length: maxDegree + 1 }, (_, i) => p[i] ?? Q.ZERO);
    return { ok: true, coeffs };
  } catch (e) {
    if (e instanceof ParseErr) return { ok: false, reason: e.reason };
    return { ok: false, reason: "invalid" };
  }
}
