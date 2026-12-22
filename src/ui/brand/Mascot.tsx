/** "Bolt", an original robot explorer drawn for MathQuest. */
export function Mascot({ size = 96, mood = "happy", title = "Bolt, el robot explorador" }: { size?: number; mood?: "happy" | "think" | "cheer"; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={title}>
      <title>{title}</title>
      <ellipse cx="60" cy="112" rx="30" ry="5" fill="#1e1b3a" opacity=".12" />
      <line x1="60" y1="14" x2="60" y2="26" stroke="#3730a3" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="11" r="6" fill="#e8634a" />
      <rect x="22" y="26" width="76" height="56" rx="22" fill="#3730a3" />
      <rect x="31" y="35" width="58" height="36" rx="14" fill="#fdf8ee" />
      {mood === "think" ? (
        <><circle cx="48" cy="52" r="5" fill="#1e1b3a" /><circle cx="72" cy="50" r="5" fill="#1e1b3a" /><path d="M50 63 h20" stroke="#1e1b3a" strokeWidth="4" strokeLinecap="round" /></>
      ) : (
        <><circle cx="48" cy="51" r="5.5" fill="#1e1b3a" /><circle cx="72" cy="51" r="5.5" fill="#1e1b3a" /><path d={mood === "cheer" ? "M46 60 q14 14 28 0" : "M48 61 q12 8 24 0"} stroke="#0d9488" strokeWidth="4.5" fill="none" strokeLinecap="round" /></>
      )}
      <rect x="36" y="84" width="48" height="20" rx="9" fill="#0d9488" />
      <circle cx="60" cy="94" r="5" fill="#fdf8ee" />
      <path d="M60 90 l2 4 -2 4 -2 -4z" fill="#e8634a" />
      <rect x="10" y="44" width="12" height="22" rx="6" fill="#4f46e5" />
      <rect x="98" y="44" width="12" height="22" rx="6" fill="#4f46e5" transform={mood === "cheer" ? "rotate(-35 104 55)" : undefined} />
    </svg>
  );
}
