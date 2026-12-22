import { describe, expect, test } from "vitest";
import { factorize, gcd, gcdN, isPrime, lcm, lcmN, parseFactorization } from "@/math/numtheory";

describe("number theory", () => {
  test("gcd/lcm", () => {
    expect(gcd(48n, 72n)).toBe(24n);
    expect(lcm(48n, 72n)).toBe(144n);
    expect(lcmN([4n, 6n, 9n])).toBe(36n);
    expect(gcdN([48n, 36n, 60n])).toBe(12n);
    expect(gcd(7n, 13n)).toBe(1n);
  });
  test("factorize", () => {
    expect(factorize(72n)).toEqual([{ prime: 2n, exp: 3 }, { prime: 3n, exp: 2 }]);
    expect(factorize(97n)).toEqual([{ prime: 97n, exp: 1 }]);
    expect(factorize(1n)).toEqual([]);
  });
  test("isPrime", () => {
    expect([2n, 3n, 5n, 97n].every(isPrime)).toBe(true);
    expect([0n, 1n, 4n, 91n].some(isPrime)).toBe(false);
  });
  test("parseFactorization accepts notations in any order", () => {
    for (const s of ["3² × 2³", "2^3·3^2", "2*2*2*3*3", "2³·3²", "3^2 x 2^3"]) {
      const r = parseFactorization(s);
      expect(r.ok, s).toBe(true);
      if (r.ok) expect(r.factors).toEqual(factorize(72n));
    }
  });
  test("parseFactorization rejects non-prime factors and garbage", () => {
    expect(parseFactorization("2^3·4").ok).toBe(false);
    expect(parseFactorization("8·9").ok).toBe(false);
    expect(parseFactorization("hello").ok).toBe(false);
    expect(parseFactorization("").ok).toBe(false);
  });
});
