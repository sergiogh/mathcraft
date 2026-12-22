import { Q } from "./rational";

export type ParsedNumber =
  | { ok: true; value: Q; form: "integer" | "decimal" | "fraction"; reduced: boolean; raw: string }
  | { ok: false; reason: "empty" | "too_long" | "invalid" | "ambiguous_separator" | "zero_denominator" };

export const MAX_INPUT_LENGTH = 32;
const MINUS = /[−–−]/g;

/** Parse a learner's numeric answer: integers, decimals ("," or "."), and fractions "a/b". Never evaluates code. */
export function parseNumberInput(input: string): ParsedNumber {
  if (typeof input !== "string") return { ok: false, reason: "invalid" };
  const raw = input;
  if (raw.length > MAX_INPUT_LENGTH) return { ok: false, reason: "too_long" };
  const s = raw.trim().replace(MINUS, "-");
  if (s === "") return { ok: false, reason: "empty" };

  if (s.includes("/")) {
    const m = /^(-)?\s*(\d+)\s*\/\s*(-)?\s*(\d+)$/.exec(s);
    if (!m) return { ok: false, reason: "invalid" };
    const num = BigInt(m[2]!);
    const den = BigInt(m[4]!);
    if (den === 0n) return { ok: false, reason: "zero_denominator" };
    const negative = Boolean(m[1]) !== Boolean(m[3]);
    const value = Q.of(negative ? -num : num, den);
    const reduced = den !== 1n && value.n === (negative ? -num : num) && value.d === den;
    return { ok: true, value, form: "fraction", reduced, raw };
  }

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  if (hasComma && hasDot) return { ok: false, reason: "ambiguous_separator" };
  // In Spain "2.500" means two thousand five hundred. A dot + exactly three digits after a non-zero lead is ambiguous.
  if (/^-?\s*[1-9]\d{0,2}(\.\d{3})+$/.test(s)) return { ok: false, reason: "ambiguous_separator" };
  const m = /^(-)?\s*(\d*)(?:[.,](\d+))?$/.exec(s);
  if (!m || (m[2] === "" && m[3] === undefined)) return { ok: false, reason: "invalid" };
  const value = Q.parseDecimal(`${m[1] ? "-" : ""}${m[2] || "0"}${m[3] !== undefined ? "." + m[3] : ""}`);
  const form = m[3] !== undefined ? "decimal" : "integer";
  return { ok: true, value, form, reduced: true, raw };
}
