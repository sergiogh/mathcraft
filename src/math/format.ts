import { Q } from "./rational";

export const MINUS_SIGN = "−";

function decimalString(q: Q, scale: number): string {
  const neg = q.n < 0n;
  const absN = neg ? -q.n : q.n;
  const scaled = (absN * 10n ** BigInt(scale)) / q.d;
  const digits = scaled.toString().padStart(scale + 1, "0");
  const out = scale > 0 ? `${digits.slice(0, -scale)},${digits.slice(-scale)}` : digits;
  return (neg ? MINUS_SIGN : "") + out;
}

/** Format for display. Decimals use a comma (Spanish school convention); negatives use the true minus sign. */
export function formatQ(q: Q, style: "decimal" | "fraction" | "auto" = "auto", fixedScale?: number): string {
  if (style === "fraction" || (style === "auto" && (q.decimalScale() === null || q.decimalScale()! > 4))) {
    const sign = q.n < 0n ? MINUS_SIGN : "";
    const absN = q.n < 0n ? -q.n : q.n;
    return q.d === 1n ? `${sign}${absN}` : `${sign}${absN}/${q.d}`;
  }
  const scale = q.decimalScale();
  if (scale === null) throw new RangeError(`${q} has no finite decimal form`);
  return decimalString(q, fixedScale !== undefined ? Math.max(fixedScale, scale) : scale);
}

/** Format a plain number/bigint as an integer string with the true minus sign. */
export function formatInt(x: bigint | number): string {
  const s = x.toString();
  return s.startsWith("-") ? MINUS_SIGN + s.slice(1) : s;
}

/** Money with exactly 2 decimals, e.g. 9,85 € */
export function formatMoney(q: Q): string {
  return `${formatQ(q, "decimal", 2)} €`;
}
