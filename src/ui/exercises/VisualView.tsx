import type { Visual } from "@/engine/types";

/** Pictures attached to a question (bars, number lines, patterns, tables). Always with a text alternative. */
export function VisualView({ v }: { v: Visual }) {
  switch (v.kind) {
    case "bar": {
      const bars = v.bars ?? 1, w = 280, h = 34;
      return (
        <svg className="visual" viewBox={`0 0 ${w + 4} ${bars * (h + 8)}`} role="img" aria-label={`${bars > 1 ? `${bars} barras, cada una dividida` : "Una barra dividida"} en ${v.parts} partes iguales, ${v.shaded} ${v.shaded === 1 ? "sombreada" : "sombreadas"}`}>
          {Array.from({ length: bars }, (_, b) => Array.from({ length: v.parts }, (_, i) => (
            <rect key={`${b}-${i}`} x={2 + (i * w) / v.parts} y={2 + b * (h + 8)} width={w / v.parts} height={h} fill={b * v.parts + i < v.shaded ? "var(--teal)" : "var(--paper)"} stroke="var(--ink)" strokeWidth="1.5" />
          )))}
        </svg>
      );
    }
    case "numberline": {
      const w = 300;
      return (
        <svg className="visual" viewBox={`0 0 ${w + 20} 60`} role="img" aria-label={`Recta numérica de ${v.from} a ${v.to} con ${v.ticks} intervalos${v.mark !== undefined ? ", con un punto marcado" : ""}`}>
          <line x1="10" y1="30" x2={w + 10} y2="30" stroke="var(--ink)" strokeWidth="2" />
          {Array.from({ length: v.ticks + 1 }, (_, i) => <line key={i} x1={10 + (i * w) / v.ticks} y1="22" x2={10 + (i * w) / v.ticks} y2="38" stroke="var(--ink)" strokeWidth={i === 0 || i === v.ticks ? 2 : 1} />)}
          <text x="10" y="55" fontSize="12" textAnchor="middle" fill="var(--ink)">{v.from}</text>
          <text x={w + 10} y="55" fontSize="12" textAnchor="middle" fill="var(--ink)">{v.to}</text>
          {v.mark !== undefined && <circle cx={10 + (v.mark * w) / v.ticks} cy="30" r="6" fill="var(--coral)" />}
        </svg>
      );
    }
    case "pattern": {
      const fig = (n: number, ox: number) => {
        const cells: [number, number][] = [];
        if (v.shape === "square") for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells.push([c, r]);
        else if (v.shape === "rect") for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) cells.push([c, r]);
        else for (let c = 0; c < n; c++) cells.push([c, 0]);
        return cells.map(([c, r], i) => <rect key={`${ox}-${i}`} x={ox + c * 9} y={4 + r * 9} width="8" height="8" rx="2" fill="var(--indigo-2)" />);
      };
      const offsets = v.figures.reduce<number[]>((acc, n, i) => [...acc, (acc[i] ?? 4) + (n + 2) * 9 + 6], [4]);
      const els = v.figures.map((n, i) => <g key={i}>{fig(n, offsets[i]!)}<text x={offsets[i]} y={96} fontSize="10" fill="var(--ink)">{`Fig ${i + 1}`}</text></g>);
      return <svg className="visual" viewBox={`0 0 ${offsets[offsets.length - 1]} 100`} role="img" aria-label={`Figuras del patrón ${v.figures.map((n, i) => `${i + 1}`).join(", ")}`}>{els}</svg>;
    }
    case "table":
      return (
        <table className="vtable">
          <thead><tr>{v.header.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{v.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
        </table>
      );
  }
}
