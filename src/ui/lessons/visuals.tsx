import type { LessonVisual } from "@/engine/lessons";

const Box = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <svg className="visual lesson-visual" viewBox="0 0 320 110" role="img" aria-label={label}>{children}</svg>
);
const bar = (y: number, parts: number, shaded: number, color: string, w = 240, x = 40) =>
  Array.from({ length: parts }, (_, i) => <rect key={`${y}-${i}`} x={x + (i * w) / parts} y={y} width={w / parts} height="22" fill={i < shaded ? color : "var(--paper)"} stroke="var(--ink)" strokeWidth="1.2" />);

/** Small original illustrations for each micro-lesson. */
export function LessonVisualView({ kind }: { kind: LessonVisual }) {
  switch (kind) {
    case "fractionBars":
      return (
        <Box label="Barras de fracciones: tres cuartos y un sexto redibujados como doceavos, nueve doceavos más dos doceavos">
          <g data-testid="fraction-bars">
            <text x="4" y="18" fontSize="12" fill="var(--ink)">3/4</text>{bar(4, 4, 3, "var(--teal)")}
            <text x="4" y="48" fontSize="12" fill="var(--ink)">1/6</text>{bar(34, 6, 1, "var(--coral)")}
            <text x="0" y="80" fontSize="12" fill="var(--ink)">12avos</text>{bar(66, 12, 9, "var(--teal)")}{bar(66, 12, 0, "none")}
            {Array.from({ length: 2 }, (_, i) => <rect key={i} x={40 + ((9 + i) * 240) / 12} y="66" width={240 / 12} height="22" fill="var(--coral)" stroke="var(--ink)" strokeWidth="1.2" />)}
            <text x="290" y="82" fontSize="13" fill="var(--ink)">11/12</text>
          </g>
        </Box>
      );
    case "numberLine":
      return (
        <Box label="Recta numérica de menos 10 a 10: ir a la izquierda resta, ir a la derecha suma">
          <line x1="20" y1="60" x2="300" y2="60" stroke="var(--ink)" strokeWidth="2" />
          {Array.from({ length: 21 }, (_, i) => <line key={i} x1={20 + i * 14} y1={i === 10 ? 50 : 55} x2={20 + i * 14} y2={i === 10 ? 70 : 65} stroke="var(--ink)" />)}
          <text x="14" y="88" fontSize="12" fill="var(--ink)">−10</text><text x="157" y="88" fontSize="12" fill="var(--ink)">0</text><text x="292" y="88" fontSize="12" fill="var(--ink)">10</text>
          <path d="M160 40 Q125 18 90 40" stroke="var(--coral)" strokeWidth="3" fill="none" markerEnd="url(#a)" /><text x="104" y="22" fontSize="12" fill="var(--coral)">− 5</text>
          <path d="M160 40 Q195 18 230 40" stroke="var(--teal)" strokeWidth="3" fill="none" /><text x="188" y="22" fontSize="12" fill="var(--teal)">+ 5</text>
        </Box>
      );
    case "placeValue":
      return (
        <Box label="Tabla de valor posicional: unidades, décimas, centésimas, milésimas">
          {["U", ",", "d", "c", "m"].map((h, i) => <g key={h}><rect x={30 + i * 54} y="14" width="50" height="34" fill={h === "," ? "none" : "var(--indigo-soft)"} stroke={h === "," ? "none" : "var(--ink)"} /><text x={55 + i * 54} y="36" textAnchor="middle" fontSize="14" fill="var(--ink)">{h}</text></g>)}
          {["3", ",", "0", "5", "0"].map((d, i) => <text key={i} x={55 + i * 54} y="82" textAnchor="middle" fontSize="24" fill="var(--ink)">{d}</text>)}
        </Box>
      );
    case "decimalAlign":
      return (
        <Box label="Suma en columna con las comas decimales alineadas">
          <text x="150" y="30" fontSize="22" textAnchor="end" fill="var(--ink)" fontFamily="monospace">12,50</text>
          <text x="150" y="58" fontSize="22" textAnchor="end" fill="var(--ink)" fontFamily="monospace">+ 3,75</text>
          <line x1="70" y1="66" x2="160" y2="66" stroke="var(--ink)" strokeWidth="2" />
          <text x="150" y="94" fontSize="22" textAnchor="end" fill="var(--teal)" fontFamily="monospace">16,25</text>
          <line x1="122" y1="8" x2="122" y2="100" stroke="var(--coral)" strokeDasharray="4 3" /><text x="170" y="56" fontSize="12" fill="var(--coral)">comas en la misma columna</text>
        </Box>
      );
    case "powerExpand":
      return (
        <Box label="Dos elevado a tres es igual a dos por dos por dos, que es ocho">
          <text x="20" y="62" fontSize="30" fill="var(--ink)">2³ = 2 · 2 · 2 = 8</text>
          <text x="20" y="96" fontSize="14" fill="var(--coral)">no 2 · 3 = 6</text>
        </Box>
      );
    case "precedenceTree":
      return (
        <Box label="Jerarquía de operaciones: primero paréntesis, luego potencias, luego multiplicaciones y divisiones, y por último sumas y restas">
          {["( )", "xⁿ", "· :", "+ −"].map((t, i) => <g key={t}><rect x={10 + i * 78} y="30" width="66" height="40" rx="10" fill={["var(--indigo)", "var(--indigo-2)", "var(--teal)", "var(--coral)"][i]} /><text x={43 + i * 78} y="57" textAnchor="middle" fontSize="18" fill="#fff">{t}</text></g>)}
          <text x="10" y="96" fontSize="12" fill="var(--ink)">de izquierda a derecha dentro de cada nivel</text>
        </Box>
      );
    case "factorTree":
      return (
        <Box label="Árbol de factores: 72 es igual a 8 por 9, que es 2 al cubo por 3 al cuadrado">
          <text x="160" y="22" textAnchor="middle" fontSize="18" fill="var(--ink)">72</text>
          <line x1="150" y1="28" x2="110" y2="50" stroke="var(--ink)" /><line x1="170" y1="28" x2="210" y2="50" stroke="var(--ink)" />
          <text x="105" y="66" textAnchor="middle" fontSize="16" fill="var(--ink)">8</text><text x="215" y="66" textAnchor="middle" fontSize="16" fill="var(--ink)">9</text>
          <text x="160" y="100" textAnchor="middle" fontSize="16" fill="var(--teal)">72 = 2³ · 3²</text>
        </Box>
      );
    case "problemSystem":
      return (
        <Box label="Pasos de un problema: leer, elegir los datos, planificar, calcular, comprobar">
          {["Lee", "Datos", "Plan", "Calcula", "Revisa"].map((t, i) => <g key={t}><circle cx={34 + i * 63} cy="50" r="24" fill={i === 4 ? "var(--teal)" : "var(--indigo-soft)"} stroke="var(--indigo)" /><text x={34 + i * 63} y="55" textAnchor="middle" fontSize="12" fill={i === 4 ? "#fff" : "var(--ink)"}>{t}</text></g>)}
        </Box>
      );
    case "inverseCheck":
      return (
        <Box label="Comprobación con la operación inversa: 84 entre 7 es 12, y 12 por 7 es 84">
          <text x="20" y="44" fontSize="22" fill="var(--ink)">84 : 7 = 12</text>
          <text x="20" y="84" fontSize="22" fill="var(--teal)">12 · 7 = 84 ✓</text>
        </Box>
      );
    case "rounding":
      return (
        <Box label="Redondear 3,47 a las décimas: mira la cifra siguiente; 7 es 5 o más, así que se redondea hacia arriba a 3,5">
          <line x1="40" y1="60" x2="280" y2="60" stroke="var(--ink)" strokeWidth="2" />
          <text x="40" y="88" fontSize="14" textAnchor="middle" fill="var(--ink)">3,4</text><text x="280" y="88" fontSize="14" textAnchor="middle" fill="var(--ink)">3,5</text>
          <line x1="160" y1="50" x2="160" y2="70" stroke="var(--ink-2)" /><circle cx="208" cy="60" r="7" fill="var(--coral)" /><text x="208" y="40" fontSize="13" textAnchor="middle" fill="var(--coral)">3,47</text>
        </Box>
      );
    case "remainder":
      return (
        <Box label="El resto tiene que ser menor que el divisor: 47 entre 6 es 7 y sobran 5">
          <text x="20" y="46" fontSize="22" fill="var(--ink)">47 = 6 · 7 + 5</text>
          <text x="20" y="86" fontSize="15" fill="var(--teal)">resto 5 &lt; divisor 6 ✓</text>
        </Box>
      );
  }
}
