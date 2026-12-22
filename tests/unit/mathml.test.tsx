import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { m, toMathML } from "@/ui/math/ast";
import { speak } from "@/ui/math/speak";
import { MathView } from "@/ui/math/MathView";
import { Q } from "@/math/rational";

describe("MathML", () => {
  test("fractions render vertically", () => {
    expect(toMathML(m.frac(3, 4))).toContain("<mfrac><mn>3</mn><mn>4</mn></mfrac>");
  });
  test("negative numbers use true minus and decimals use comma", () => {
    expect(toMathML(m.num(-7))).toContain("−7");
    expect(toMathML(m.num(Q.parseDecimal("2.35")))).toContain("<mn>2,35</mn>");
  });
  test("powers and roots", () => {
    expect(toMathML(m.pow(2, 5))).toBe("<msup><mn>2</mn><mn>5</mn></msup>");
    expect(toMathML(m.sqrt(144))).toBe("<msqrt><mn>144</mn></msqrt>");
  });
  test("speech", () => {
    expect(speak(m.pow(m.paren(m.num(-3)), 2))).toBe("abre paréntesis menos 3 cierra paréntesis al cuadrado");
    expect(speak(m.row(m.frac(3, 4), m.op("+"), m.frac(1, 6)))).toBe("3 sobre 4 más 1 sobre 6");
    expect(speak(m.pow(2, 5))).toBe("2 elevado a 5");
  });
  test("MathView renders math element with aria-label", () => {
    const html = renderToStaticMarkup(<MathView node={m.frac(3, 4)} />);
    expect(html).toContain("<math");
    expect(html).toContain('aria-label="3 sobre 4"');
  });
  test("text with markup is escaped", () => {
    expect(toMathML(m.text("<b>"))).toContain("&lt;b&gt;");
  });
});
