import { Q } from "@/math/rational";
import { formatQ, formatInt } from "@/math/format";

export type Op = "+" | "−" | "·" | ":" | "=" | "<" | ">" | "≈" | "?" | ";" | "," | "≠" | "≤" | "≥" | "→";
export type MathNode =
  | { t: "num"; v: string }
  | { t: "var"; v: string }
  | { t: "text"; v: string }
  | { t: "op"; v: Op }
  | { t: "frac"; n: MathNode; d: MathNode }
  | { t: "pow"; b: MathNode; e: MathNode }
  | { t: "sqrt"; x: MathNode }
  | { t: "paren"; x: MathNode }
  | { t: "row"; xs: MathNode[] }
  | { t: "blank" };

type Numish = Q | bigint | number | string | MathNode;

const isNode = (x: unknown): x is MathNode => typeof x === "object" && x !== null && "t" in x;

function numText(x: Q | bigint | number | string): string {
  if (x instanceof Q) return formatQ(x, x.isFiniteDecimal() ? "decimal" : "fraction");
  if (typeof x === "string") return x.replace(/^-/, "−");
  if (typeof x === "number" && !Number.isInteger(x)) return formatQ(Q.parseDecimal(String(x)), "decimal");
  return formatInt(x);
}

const node = (x: Numish): MathNode => (isNode(x) ? x : m.num(x));

export const m = {
  num(x: Q | bigint | number | string): MathNode {
    if (x instanceof Q && !x.isFiniteDecimal()) return m.frac(x.n < 0n ? -x.n : x.n, x.d, x.n < 0n);
    return { t: "num", v: numText(x) };
  },
  /** Fraction; if negative, renders as −(a/b). */
  frac(a: Numish, b: Numish, negative = false): MathNode {
    const f: MathNode = { t: "frac", n: node(a), d: node(b) };
    return negative ? { t: "row", xs: [{ t: "op", v: "−" }, f] } : f;
  },
  /** Rational as a vertical fraction (integers stay integers). */
  q(x: Q): MathNode {
    if (x.isInteger()) return m.num(x.n);
    const neg = x.n < 0n;
    return m.frac(neg ? -x.n : x.n, x.d, neg);
  },
  pow: (b: Numish, e: Numish): MathNode => ({ t: "pow", b: node(b), e: node(e) }),
  sqrt: (x: Numish): MathNode => ({ t: "sqrt", x: node(x) }),
  paren: (x: Numish): MathNode => ({ t: "paren", x: node(x) }),
  row: (...xs: Numish[]): MathNode => ({ t: "row", xs: xs.map(node) }),
  op: (v: Op): MathNode => ({ t: "op", v }),
  v: (name: string): MathNode => ({ t: "var", v: name }),
  text: (v: string): MathNode => ({ t: "text", v }),
  blank: (): MathNode => ({ t: "blank" }),
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function toMathML(n: MathNode): string {
  switch (n.t) {
    case "num": return `<mn>${esc(n.v)}</mn>`;
    case "var": return `<mi>${esc(n.v)}</mi>`;
    case "text": return `<mtext>${esc(n.v)}</mtext>`;
    case "op": return `<mo>${esc(n.v)}</mo>`;
    case "frac": return `<mfrac>${toMathML(n.n)}${toMathML(n.d)}</mfrac>`;
    case "pow": return `<msup>${toMathML(n.b)}${toMathML(n.e)}</msup>`;
    case "sqrt": return `<msqrt>${toMathML(n.x)}</msqrt>`;
    case "paren": return `<mrow><mo>(</mo>${toMathML(n.x)}<mo>)</mo></mrow>`;
    case "row": return `<mrow>${n.xs.map(toMathML).join("")}</mrow>`;
    case "blank": return `<mspace width="2em" class="mq-blank"></mspace>`;
  }
}

/** Plain-text rendering for logs, CSV export and fallbacks. */
export function toPlain(n: MathNode): string {
  switch (n.t) {
    case "num": case "var": case "text": return n.v;
    case "op": return ` ${n.v} `.replace(/ ([;,]) /, "$1 ");
    case "frac": return `${wrap(n.n)}/${wrap(n.d)}`;
    case "pow": return `${wrap(n.b)}^${wrap(n.e)}`;
    case "sqrt": return `√${wrap(n.x)}`;
    case "paren": return `(${toPlain(n.x)})`;
    case "row": return n.xs.map(toPlain).join("").replace(/\s+/g, " ").trim();
    case "blank": return "□";
  }
}
const wrap = (n: MathNode) => (n.t === "row" ? `(${toPlain(n)})` : toPlain(n));
