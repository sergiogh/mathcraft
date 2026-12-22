import { describe, expect, test } from "vitest";
import { parsePolyN } from "@/math/expr";
import { Q } from "@/math/rational";

const coeffs = (s: string, max: 0 | 1 | 2 = 2) => {
  const r = parsePolyN(s, max);
  if (!r.ok) throw new Error(`${s}: ${r.reason}`);
  return r.coeffs.map((c) => c.toString());
};

describe("parsePolyN", () => {
  test("implicit multiplication and expansion", () => {
    expect(coeffs("n(n+1)")).toEqual(["0", "1", "1"]);
    expect(coeffs("2n+2")).toEqual(["2", "2", "0"]);
    expect(coeffs("n² + n")).toEqual(["0", "1", "1"]);
    expect(coeffs("n^2+n")).toEqual(["0", "1", "1"]);
    expect(coeffs("2(n+1)")).toEqual(["2", "2", "0"]);
    expect(coeffs("(n+1)n")).toEqual(["0", "1", "1"]);
    expect(coeffs("4 + 2·n − 2")).toEqual(["2", "2", "0"]);
    expect(coeffs("n*n")).toEqual(["0", "0", "1"]);
  });
  test("decimal coefficients with comma", () => {
    const r = parsePolyN("1,50+0,75n", 1);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.coeffs[0]!.eq(Q.of(3, 2))).toBe(true);
      expect(r.coeffs[1]!.eq(Q.of(3, 4))).toBe(true);
    }
  });
  test("division by a constant", () => {
    expect(coeffs("n(n+1)/2")).toEqual(["0", "1/2", "1/2"]);
  });
  test("rejections", () => {
    expect(parsePolyN("2m+1", 2)).toEqual({ ok: false, reason: "unknown_variable" });
    expect(parsePolyN("n^3", 2)).toEqual({ ok: false, reason: "degree" });
    expect(parsePolyN("n²", 1)).toEqual({ ok: false, reason: "degree" });
    expect(parsePolyN("2/n", 2)).toEqual({ ok: false, reason: "invalid" });
    expect(parsePolyN("2/0", 2)).toEqual({ ok: false, reason: "invalid" });
    expect(parsePolyN("2n+", 2)).toEqual({ ok: false, reason: "invalid" });
    expect(parsePolyN("", 2)).toEqual({ ok: false, reason: "invalid" });
    expect(parsePolyN("n".repeat(61), 2)).toEqual({ ok: false, reason: "too_long" });
    expect(parsePolyN("alert(1)", 2).ok).toBe(false);
  });
});
