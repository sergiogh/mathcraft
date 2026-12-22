/** Original island illustration for a curriculum unit. mastery 0..100 fills the flag; null = not explored. */
export function Island({ hue, mastery, size = 120, label }: { hue: string; mastery: number | null; size?: number; label: string }) {
  const h = mastery === null ? 0 : Math.max(0, Math.min(100, mastery));
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 160 120" role="img" aria-label={label}>
      <ellipse cx="80" cy="96" rx="74" ry="16" fill="#0d9488" opacity=".18" />
      <path d="M14 92 Q40 56 80 58 Q124 56 146 92 Q80 108 14 92z" fill={hue} />
      <path d="M30 90 Q80 98 132 90" stroke="#fdf8ee" strokeWidth="3" fill="none" opacity=".6" />
      <line x1="80" y1="58" x2="80" y2="18" stroke="#1e1b3a" strokeWidth="3" />
      <rect x="80" y="20" width="34" height="20" rx="3" fill="#fdf8ee" stroke="#1e1b3a" strokeWidth="2" />
      <rect x="80" y="20" width={(34 * h) / 100} height="20" rx="3" fill="#e8634a" />
      {mastery === null && <circle cx="58" cy="76" r="6" fill="#fdf8ee" opacity=".7" />}
    </svg>
  );
}
