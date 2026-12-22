import type { ExercisePublic } from "@/engine/types";
import { partsOf } from "./parts";

type Any = { text?: string; ids?: string[]; quotient?: string; remainder?: string; parts?: Record<string, Any> } | null | undefined;

/** Human-readable rendering of a stored input or a canonical answer, part by part. */
export function showInput(ex: ExercisePublic, input: unknown): { label: string; value: string }[] {
  const parts = partsOf(ex);
  const v = input as Any;
  const byPart: Record<string, Any> = ex.interaction === "steps" ? (v?.parts ?? (v as Record<string, Any>) ?? {}) : { [parts[0]!.id]: v };
  return parts.map((p) => {
    const x = byPart[p.id];
    const lookup = (ids: string[]) => ids.map((id) => (p.choices ?? p.items ?? []).find((c) => c.id === id)?.text ?? id);
    const value = !x ? "—" : x.text !== undefined ? x.text : x.ids ? (p.interaction === "order" ? lookup(x.ids).join(" → ") : lookup(x.ids).join(", ") || "—")
      : x.quotient !== undefined ? `cociente ${x.quotient}, resto ${x.remainder}` : "—";
    return { label: parts.length > 1 ? p.label : "", value: value + (p.unit && x?.text ? ` ${p.unit}` : "") };
  });
}
