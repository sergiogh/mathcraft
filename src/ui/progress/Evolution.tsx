type Point = { label: string; mode: string; accuracy: number };

/** Accuracy per finished session, with the same data as a table for screen readers. */
export function Evolution({ points }: { points: Point[] }) {
  const W = 560, H = 180, P = 28;
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, points.length - 1);
  const y = (v: number) => H - P - v * (H - 2 * P);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.accuracy).toFixed(1)}`).join(" ");
  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="evo-desc">
        <desc id="evo-desc">Precisión en tus últimas {points.length} sesiones, del {Math.round(points[0]!.accuracy * 100)} % al {Math.round(points.at(-1)!.accuracy * 100)} %.</desc>
        {[0, 0.5, 1].map((v) => (
          <g key={v}><line x1={P} x2={W - P} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={4} y={y(v) + 4} fontSize="11" fill="currentColor">{v * 100}%</text></g>
        ))}
        <path d={d} fill="none" stroke="var(--indigo)" strokeWidth={2.5} strokeLinejoin="round" />
        {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.accuracy)} r={3.5} fill="var(--indigo)" />)}
      </svg>
      <details><summary className="small">Ver como tabla</summary>
        <table className="data"><thead><tr><th>Fecha</th><th>Sesión</th><th>Precisión</th></tr></thead>
          <tbody>{points.map((p, i) => <tr key={i}><td>{p.label}</td><td>{p.mode}</td><td>{Math.round(p.accuracy * 100)} %</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
