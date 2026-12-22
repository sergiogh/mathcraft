import { describe, expect, test } from "vitest";
import { Q } from "@/math/rational";

describe("Q", () => {
  test("normalizes sign and gcd", () => {
    const a = Q.of(6, 8);
    expect([a.n, a.d]).toEqual([3n, 4n]);
    const b = Q.of(1, -2);
    expect([b.n, b.d]).toEqual([-1n, 2n]);
    expect(Q.of(0, -5).d).toBe(1n);
  });
  test("arithmetic is exact", () => {
    expect(Q.of(3, 4).add(Q.of(1, 6)).eq(Q.of(11, 12))).toBe(true);
    expect(Q.of(7, 10).sub(Q.of(2, 5)).eq(Q.of(3, 10))).toBe(true);
    expect(Q.of(4, 5).div(Q.of(2, 15)).eq(Q.of(6))).toBe(true);
    expect(Q.of(-3, 4).pow(2).eq(Q.of(9, 16))).toBe(true);
    expect(Q.of(2).pow(-2).eq(Q.of(1, 4))).toBe(true);
  });
  test("division by zero throws", () => {
    expect(() => Q.of(1).div(Q.of(0))).toThrow();
    expect(() => Q.of(1, 0)).toThrow();
  });
  test("decimal parsing and scale", () => {
    expect(Q.parseDecimal("4.2").div(Q.parseDecimal("0.06")).eq(Q.of(70))).toBe(true);
    expect(Q.parseDecimal("0.375").eq(Q.of(3, 8))).toBe(true);
    expect(Q.parseDecimal("-1.5").eq(Q.of(-3, 2))).toBe(true);
    expect(Q.of(3, 8).decimalScale()).toBe(3);
    expect(Q.of(1, 3).decimalScale()).toBeNull();
    expect(Q.of(1, 3).isFiniteDecimal()).toBe(false);
    expect(Q.of(4).isInteger()).toBe(true);
  });
  test("compare and json roundtrip", () => {
    expect(Q.of(5, 8).cmp(Q.of(3, 4))).toBe(-1);
    expect(Q.of(3, 4).cmp(Q.of(6, 8))).toBe(0);
    const j = Q.of(-11, 12).toJSON();
    expect(j).toEqual({ numerator: "-11", denominator: "12" });
    expect(Q.fromJSON(j).eq(Q.of(-11, 12))).toBe(true);
  });
});
