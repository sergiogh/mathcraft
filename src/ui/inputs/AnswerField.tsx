"use client";
import type { Choice, Interaction, OrderItem } from "@/engine/types";
import { ChoiceField, OrderField, TextField } from "./fields";
import type { PartValue } from "./types";

const HINTS: Partial<Record<Interaction, string>> = {
  fraction: "Escribe una fracción como 3/4.",
  factorization: "Escribe los primos con potencias, como 2^3 · 3 (o 2^3*3).",
  expression: "Usa n, como 2n + 1 o n^2 + n.",
};

export type FieldProps = {
  id: string; label: string; interaction: Exclude<Interaction, "steps">; choices?: Choice[]; items?: OrderItem[]; unit?: string;
  value: PartValue | undefined; onChange: (v: PartValue) => void; onFocus?: (sub?: "quotient" | "remainder") => void; onEnter?: () => void; disabled?: boolean; autoFocus?: boolean;
};

/** One answer box for any interaction type. */
export function AnswerField(p: FieldProps) {
  switch (p.interaction) {
    case "choice": case "truefalse": case "multi":
      return <ChoiceField id={p.id} label={p.label} choices={p.choices ?? []} multi={p.interaction === "multi"} disabled={p.disabled} value={p.value && "ids" in p.value ? p.value.ids : []} onChange={(ids) => p.onChange({ ids })} />;
    case "order":
      return <OrderField id={p.id} label={p.label} items={p.items ?? []} disabled={p.disabled} value={p.value && "ids" in p.value ? p.value.ids : []} onChange={(ids) => p.onChange({ ids })} />;
    case "qr": {
      const v = p.value && "quotient" in p.value ? p.value : { quotient: "", remainder: "" };
      return (
        <div className="row qr">
          <TextField id={`${p.id}-q`} label="Cociente" value={v.quotient} onChange={(quotient) => p.onChange({ ...v, quotient })} onFocus={() => p.onFocus?.("quotient")} onEnter={p.onEnter} disabled={p.disabled} autoFocus={p.autoFocus} />
          <TextField id={`${p.id}-r`} label="Resto" value={v.remainder} onChange={(remainder) => p.onChange({ ...v, remainder })} onFocus={() => p.onFocus?.("remainder")} onEnter={p.onEnter} disabled={p.disabled} />
        </div>
      );
    }
    default:
      return (
        <TextField id={p.id} label={p.label} unit={p.unit} hint={HINTS[p.interaction]} inputMode={p.interaction === "expression" || p.interaction === "factorization" ? "text" : "decimal"}
          value={p.value && "text" in p.value ? p.value.text : ""} onChange={(text) => p.onChange({ text })} onFocus={() => p.onFocus?.()} onEnter={p.onEnter} disabled={p.disabled} autoFocus={p.autoFocus} />
      );
  }
}
