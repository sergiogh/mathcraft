import { describe, expect, test } from "vitest";
import { Q } from "@/math/rational";
import { parseNumberInput } from "@/math/parse";
import { formatQ } from "@/math/format";

const ok = (s: string) => {
  const r = parseNumberInput(s);
  if (!r.ok) throw new Error(`expected ok for ${JSON.stringify(s)}: ${r.reason}`);
  return r;
};
const fail = (s: string) => {
  const r = parseNumberInput(s);
  if (r.ok) throw new Error(`expected failure for ${JSON.stringify(s)}`);
  return r.reason;
};

describe("parseNumberInput", () => {
  test.each(["0,84", ".84", "0.840", " 0,84 ", ",84"])("%s equals 21/25 decimal", (s) => {
    const r = ok(s);
    expect(r.value.eq(Q.of(21, 25))).toBe(true);
    expect(r.form).toBe("decimal");
  });
  test("mixed separators are ambiguous", () => {
    expect(fail("0,84.0")).toBe("ambiguous_separator");
    expect(fail("1.000,5")).toBe("ambiguous_separator");
  });
  test("thousands-like grouping rejected", () => {
    expect(fail("1 000")).toBe("invalid");
    expect(fail("1,000,5")).toBe("invalid");
  });
  test("minus signs", () => {
    expect(ok("−3").value.eq(Q.of(-3))).toBe(true);
    expect(ok("-3").value.eq(Q.of(-3))).toBe(true);
    expect(ok("- 3").value.eq(Q.of(-3))).toBe(true);
    expect(ok("-3").form).toBe("integer");
  });
  test("fractions", () => {
    const r = ok("6/8");
    expect(r.value.eq(Q.of(3, 4))).toBe(true);
    expect(r.form).toBe("fraction");
    expect(r.reduced).toBe(false);
    expect(ok("3/4").reduced).toBe(true);
    expect(ok("-3/4").value.eq(Q.of(-3, 4))).toBe(true);
    expect(ok("3 / 4").value.eq(Q.of(3, 4))).toBe(true);
    expect(ok("6/3").reduced).toBe(false);
  });
  test("failures", () => {
    expect(fail("3/0")).toBe("zero_denominator");
    expect(fail("0/0")).toBe("zero_denominator");
    expect(fail("")).toBe("empty");
    expect(fail("   ")).toBe("empty");
    expect(fail("1".repeat(33))).toBe("too_long");
    expect(fail("3//4")).toBe("invalid");
    expect(fail("abc")).toBe("invalid");
    expect(fail("1e5")).toBe("invalid");
    expect(fail("--3")).toBe("invalid");
  });
  test("decimal with trailing zeros keeps value", () => {
    expect(ok("0.840").value.eq(Q.of(21, 25))).toBe(true);
    expect(ok("1,000").value.eq(Q.of(1))).toBe(true);
    expect(ok("12.50").form).toBe("decimal");
  });
  test("a dot followed by exactly three digits reads as a Spanish thousands separator: ambiguous, never graded", () => {
    for (const t of ["1.000", "2.500", "-12.345", "1.000.000"]) expect(fail(t)).toBe("ambiguous_separator");
    expect(ok("0.375").value.eq(Q.of(3, 8))).toBe(true);
    expect(ok("1.5").value.eq(Q.of(3, 2))).toBe(true);
  });
});

describe("formatQ", () => {
  test("decimal comma", () => {
    expect(formatQ(Q.of(21, 25), "decimal")).toBe("0,84");
    expect(formatQ(Q.parseDecimal("9.85"), "decimal")).toBe("9,85");
    expect(formatQ(Q.of(-5, 4), "decimal")).toBe("−1,25");
    expect(formatQ(Q.of(70), "decimal")).toBe("70");
  });
  test("fraction", () => {
    expect(formatQ(Q.of(-3, 2), "fraction")).toBe("−3/2");
    expect(formatQ(Q.of(4), "fraction")).toBe("4");
  });
  test("auto picks decimal when finite and short, else fraction", () => {
    expect(formatQ(Q.of(1, 3), "auto")).toBe("1/3");
    expect(formatQ(Q.of(3, 8), "auto")).toBe("0,375");
  });
});
