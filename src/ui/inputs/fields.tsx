"use client";
import type { Choice, OrderItem } from "@/engine/types";
import { MathView, parseMath } from "@/ui/math/MathView";

const Rich = ({ text, math }: { text: string; math?: string }) => {
  const node = parseMath(math);
  return node ? <MathView node={node} /> : <>{text}</>;
};

/**
 * Answer box. Always the full text keyboard on phones: numeric pads lack "/", "-" and, in some locales, the decimal comma,
 * so fractions, negatives and Spanish decimals could not be typed. Touch devices in practice also get the on-screen Keypad.
 */
export function TextField({ id, label, value, onChange, onFocus, onEnter, unit, hint, disabled, autoFocus }: {
  id: string; label: string; value: string; onChange: (v: string) => void; onFocus?: () => void; onEnter?: () => void; unit?: string; hint?: string; disabled?: boolean; autoFocus?: boolean;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="row nowrap">
        <input id={id} type="text" inputMode="text" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} maxLength={60}
          className="answer-input" value={value} disabled={disabled} autoFocus={autoFocus} aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.target.value)} onFocus={onFocus} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onEnter?.(); } }} />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {hint && <p id={`${id}-hint`} className="muted small">{hint}</p>}
    </div>
  );
}

export function ChoiceField({ id, label, choices, value, onChange, multi, disabled }: { id: string; label: string; choices: Choice[]; value: string[]; onChange: (ids: string[]) => void; multi?: boolean; disabled?: boolean }) {
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="choices" role={multi ? "group" : "radiogroup"} aria-label={label}>
        {choices.map((c) => {
          const on = value.includes(c.id);
          return (
            <button key={c.id} id={`${id}-${c.id}`} type="button" role={multi ? "checkbox" : "radio"} aria-checked={on} disabled={disabled} className={`choice ${on ? "on" : ""}`}
              onClick={() => onChange(multi ? (on ? value.filter((x) => x !== c.id) : [...value, c.id]) : [c.id])}>
              <Rich text={c.text} math={c.math} />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function OrderField({ id, label, items, value, onChange, disabled }: { id: string; label: string; items: OrderItem[]; value: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const order = value.length === items.length ? value : items.map((i) => i.id);
  const byId = new Map(items.map((i) => [i.id, i]));
  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <ol className="order" id={id}>
        {order.map((oid, i) => (
          <li key={oid} className="order-row">
            <span className="order-text"><Rich text={byId.get(oid)!.text} math={byId.get(oid)!.math} /></span>
            <button type="button" className="btn secondary sm" disabled={disabled || i === 0} aria-label={`Subir ${byId.get(oid)!.text}`} onClick={() => { if (value.length !== items.length) onChange(order); move(i, -1); }}>↑</button>
            <button type="button" className="btn secondary sm" disabled={disabled || i === order.length - 1} aria-label={`Bajar ${byId.get(oid)!.text}`} onClick={() => { if (value.length !== items.length) onChange(order); move(i, 1); }}>↓</button>
          </li>
        ))}
      </ol>
    </fieldset>
  );
}
