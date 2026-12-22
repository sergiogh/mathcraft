import { bigGcd } from "./rational";

export type PrimePower = { prime: bigint; exp: number };

export const gcd = (a: bigint, b: bigint): bigint => bigGcd(a, b);
export const lcm = (a: bigint, b: bigint): bigint => (a === 0n || b === 0n ? 0n : (a < 0n ? -a : a) / bigGcd(a, b) * (b < 0n ? -b : b));
export const gcdN = (xs: bigint[]): bigint => xs.reduce((g, x) => gcd(g, x), 0n);
export const lcmN = (xs: bigint[]): bigint => xs.reduce((l, x) => lcm(l, x), 1n);

export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  for (let p = 2n; p * p <= n; p++) if (n % p === 0n) return false;
  return true;
}

/** Prime factorization by trial division (inputs ≤ 10^9 in this app). Sorted by prime. */
export function factorize(n: bigint): PrimePower[] {
  if (n < 1n) throw new RangeError("factorize requires n ≥ 1");
  const out: PrimePower[] = [];
  for (let p = 2n; p * p <= n; p++) {
    let e = 0;
    while (n % p === 0n) { n /= p; e++; }
    if (e) out.push({ prime: p, exp: e });
  }
  if (n > 1n) out.push({ prime: n, exp: 1 });
  return out;
}

const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9" };

/** Parse "2^3·3^2", "2³ × 3²", "2*2*2*3*3", any order. All bases must be prime. */
export function parseFactorization(s: string):
  | { ok: true; factors: PrimePower[]; /** a prime appeared in more than one term (2 · 2 · 3 instead of 2² · 3) */ repeated: boolean }
  | { ok: false; reason: "invalid" | "not_prime" | "too_long" } {
  if (typeof s !== "string" || s.length > 80) return { ok: false, reason: "too_long" };
  const norm = s.trim().replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => "^" + [...m].map((c) => SUP[c]).join(""));
  if (!norm) return { ok: false, reason: "invalid" };
  const terms = norm.split(/\s*[×x*·.]\s*/i);
  const acc = new Map<bigint, number>();
  let repeated = false;
  for (const t of terms) {
    const m = /^(\d{1,9})(?:\s*\^\s*(\d{1,2}))?$/.exec(t.trim());
    if (!m) return { ok: false, reason: "invalid" };
    const p = BigInt(m[1]!);
    const e = m[2] ? Number(m[2]) : 1;
    if (e < 1) return { ok: false, reason: "invalid" };
    if (!isPrime(p)) return { ok: false, reason: "not_prime" };
    if (acc.has(p)) repeated = true;
    acc.set(p, (acc.get(p) ?? 0) + e);
  }
  const factors = [...acc.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([prime, exp]) => ({ prime, exp }));
  return { ok: true, factors, repeated };
}

export function factorsEqual(a: PrimePower[], b: PrimePower[]): boolean {
  return a.length === b.length && a.every((f, i) => f.prime === b[i]!.prime && f.exp === b[i]!.exp);
}
