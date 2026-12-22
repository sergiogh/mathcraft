/** Exact rational numbers over BigInt. Always normalized: d > 0, gcd(|n|, d) = 1. */
export type RationalJSON = { numerator: string; denominator: string };

const abs = (x: bigint) => (x < 0n ? -x : x);
export function bigGcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export class Q {
  readonly n: bigint;
  readonly d: bigint;

  private constructor(n: bigint, d: bigint) {
    if (d === 0n) throw new RangeError("zero denominator");
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = bigGcd(n, d) || 1n;
    this.n = n / g;
    this.d = d / g;
  }

  static of(n: bigint | number, d: bigint | number = 1n): Q {
    const toBig = (x: bigint | number) => {
      if (typeof x === "number" && !Number.isInteger(x)) throw new RangeError(`non-integer ${x}`);
      return BigInt(x);
    };
    return new Q(toBig(n), toBig(d));
  }

  static readonly ZERO = Q.of(0);
  static readonly ONE = Q.of(1);

  /** Parse a canonical decimal string using '.' (e.g. "-4.25"). Strict. */
  static parseDecimal(s: string): Q {
    const m = /^(-)?(\d*)(?:\.(\d+))?$/.exec(s);
    if (!m || (m[2] === "" && !m[3])) throw new SyntaxError(`bad decimal ${s}`);
    const frac = m[3] ?? "";
    const n = BigInt((m[2] || "0") + frac);
    return new Q(m[1] ? -n : n, 10n ** BigInt(frac.length));
  }

  static fromJSON(j: RationalJSON): Q {
    return new Q(BigInt(j.numerator), BigInt(j.denominator));
  }

  add(o: Q): Q { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Q): Q { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Q): Q { return new Q(this.n * o.n, this.d * o.d); }
  div(o: Q): Q {
    if (o.n === 0n) throw new RangeError("division by zero");
    return new Q(this.n * o.d, this.d * o.n);
  }
  neg(): Q { return new Q(-this.n, this.d); }
  abs(): Q { return new Q(abs(this.n), this.d); }
  pow(e: number): Q {
    if (!Number.isInteger(e)) throw new RangeError("integer exponent required");
    if (e < 0) return Q.ONE.div(this.pow(-e));
    const E = BigInt(e);
    return new Q(this.n ** E, this.d ** E);
  }
  cmp(o: Q): -1 | 0 | 1 {
    const l = this.n * o.d;
    const r = o.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  }
  eq(o: Q): boolean { return this.n === o.n && this.d === o.d; }
  isZero(): boolean { return this.n === 0n; }
  isInteger(): boolean { return this.d === 1n; }
  sign(): -1 | 0 | 1 { return this.n < 0n ? -1 : this.n > 0n ? 1 : 0; }

  /** Number of decimal places of the finite decimal expansion, or null if infinite. */
  decimalScale(): number | null {
    let d = this.d;
    let twos = 0;
    let fives = 0;
    while (d % 2n === 0n) { d /= 2n; twos++; }
    while (d % 5n === 0n) { d /= 5n; fives++; }
    return d === 1n ? Math.max(twos, fives) : null;
  }
  isFiniteDecimal(): boolean { return this.decimalScale() !== null; }

  /** Integer value; throws if not integer. */
  toBigInt(): bigint {
    if (this.d !== 1n) throw new RangeError("not an integer");
    return this.n;
  }
  /** Approximate number — display/heuristics only, never equality. */
  toNumber(): number { return Number(this.n) / Number(this.d); }

  toJSON(): RationalJSON { return { numerator: this.n.toString(), denominator: this.d.toString() }; }
  toString(): string { return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`; }
}

export const q = (n: bigint | number, d: bigint | number = 1n) => Q.of(n, d);
export const dec = (s: string) => Q.parseDecimal(s.replace(",", "."));
