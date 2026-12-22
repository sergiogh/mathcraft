export type PartValue = { text: string } | { ids: string[] } | { quotient: string; remainder: string };
export type AnswerState = Record<string, PartValue | undefined>;
export const MAIN = "main";

export const isEmpty = (v: PartValue | undefined): boolean =>
  !v || ("text" in v ? v.text.trim() === "" : "ids" in v ? v.ids.length === 0 : v.quotient.trim() === "" || v.remainder.trim() === "");
