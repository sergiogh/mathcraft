import type { MathNode } from "./ast";

const OPS: Record<string, string> = {
  "+": "más", "−": "menos", "·": "por", ":": "entre", "×": "por", "÷": "entre", "=": "igual a", "<": "es menor que", ">": "es mayor que",
  "≈": "es aproximadamente", "?": "cuánto", ";": ",", ",": ",", "≠": "es distinto de", "≤": "es menor o igual que", "≥": "es mayor o igual que", "→": "da",
};

/** Spoken Spanish for screen readers. */
export function speak(n: MathNode): string {
  switch (n.t) {
    case "num": return n.v.replace(/^−/, "menos ");
    case "var": case "text": return n.v;
    case "op": return OPS[n.v] ?? n.v;
    case "frac": return `${speak(n.n)} sobre ${speak(n.d)}`;
    case "pow": {
      const e = n.e.t === "num" ? n.e.v : null;
      const base = speak(n.b);
      if (e === "2") return `${base} al cuadrado`;
      if (e === "3") return `${base} al cubo`;
      return `${base} elevado a ${speak(n.e)}`;
    }
    case "sqrt": return `raíz cuadrada de ${speak(n.x)}`;
    case "paren": return `abre paréntesis ${speak(n.x)} cierra paréntesis`;
    case "row": return n.xs.map(speak).join(" ").replace(/\s+,/g, ",").replace(/\s+/g, " ").trim();
    case "blank": return "hueco";
  }
}
