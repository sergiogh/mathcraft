"use client";
const KEYS = ["7", "8", "9", "⌫", "4", "5", "6", "/", "1", "2", "3", "−", "0", ",", "^", "✓"] as const;
export type KeypadKey = (typeof KEYS)[number];

/** On-screen keypad for touch devices. Keys ≥ 44 px. ✓ submits. */
export function Keypad({ onKey, disabled }: { onKey: (k: KeypadKey) => void; disabled?: boolean }) {
  return (
    <div className="keypad" role="group" aria-label="Teclado numérico">
      {KEYS.map((k) => (
        <button key={k} type="button" disabled={disabled} className={k === "✓" ? "key key-ok" : k === "⌫" ? "key key-del" : "key"}
          aria-label={k === "⌫" ? "Borrar" : k === "✓" ? "Comprobar" : k === "−" ? "Menos" : k === "/" ? "Barra de fracción" : k === "^" ? "Potencia" : k === "," ? "Coma decimal" : k}
          onPointerDown={(e) => e.preventDefault()} onClick={() => onKey(k)}>{k}</button>
      ))}
    </div>
  );
}

export function applyKey(value: string, k: KeypadKey): string {
  if (k === "⌫") return value.slice(0, -1);
  if (k === "✓") return value;
  if (k === "−") return value + "-";
  return (value + k).slice(0, 32);
}
