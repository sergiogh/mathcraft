import type { AvatarId } from "@/curriculum/avatars";

const C: Record<AvatarId, [string, string]> = {
  compass: ["#3730a3", "#fdf8ee"], lantern: ["#c58b0f", "#fff4d6"], kite: ["#e8634a", "#fde4de"], comet: ["#4f46e5", "#e0e7ff"],
  fox: ["#e8634a", "#fff1e8"], owl: ["#7c5a3a", "#f5ead8"], turtle: ["#0d9488", "#ccfbf1"], whale: ["#2563eb", "#dbeafe"],
  cactus: ["#15803d", "#dcfce7"], rocket: ["#be185d", "#fce7f3"], map: ["#a16207", "#fef3c7"], crystal: ["#7c3aed", "#ede9fe"],
};

function Glyph({ id, fg }: { id: AvatarId; fg: string }) {
  switch (id) {
    case "compass": return <><circle cx="32" cy="32" r="15" fill="none" stroke={fg} strokeWidth="4" /><path d="M32 20 l5 12 -5 12 -5 -12z" fill={fg} /></>;
    case "lantern": return <><rect x="23" y="20" width="18" height="24" rx="6" fill={fg} /><rect x="27" y="15" width="10" height="5" rx="2" fill={fg} /><circle cx="32" cy="32" r="5" fill="#fff" /></>;
    case "kite": return <><path d="M32 14 L46 30 L32 46 L18 30z" fill={fg} /><path d="M32 46 q4 6 0 10" stroke={fg} strokeWidth="3" fill="none" /></>;
    case "comet": return <><circle cx="38" cy="26" r="8" fill={fg} /><path d="M32 30 L14 46 M34 34 L20 50 M30 26 L12 38" stroke={fg} strokeWidth="3" strokeLinecap="round" /></>;
    case "fox": return <><path d="M18 22 L26 34 L38 34 L46 22 L44 40 Q32 52 20 40z" fill={fg} /><circle cx="27" cy="38" r="2" fill="#fff" /><circle cx="37" cy="38" r="2" fill="#fff" /></>;
    case "owl": return <><ellipse cx="32" cy="34" rx="14" ry="16" fill={fg} /><circle cx="26" cy="30" r="5" fill="#fff" /><circle cx="38" cy="30" r="5" fill="#fff" /><circle cx="26" cy="30" r="2" fill={fg} /><circle cx="38" cy="30" r="2" fill={fg} /><path d="M30 37 l2 4 2 -4z" fill="#c58b0f" /></>;
    case "turtle": return <><ellipse cx="32" cy="34" rx="15" ry="10" fill={fg} /><circle cx="48" cy="32" r="4" fill={fg} /><path d="M24 30 h16 M26 36 h12" stroke="#fff" strokeWidth="2" /></>;
    case "whale": return <><path d="M14 34 Q16 22 32 22 Q46 22 46 34 Q46 44 30 44 Q18 44 14 34z" fill={fg} /><path d="M46 34 l8 -6 v12z" fill={fg} /><circle cx="24" cy="31" r="2" fill="#fff" /></>;
    case "cactus": return <><rect x="28" y="16" width="8" height="32" rx="4" fill={fg} /><path d="M28 32 h-6 v-8" stroke={fg} strokeWidth="5" fill="none" strokeLinecap="round" /><path d="M36 28 h6 v-8" stroke={fg} strokeWidth="5" fill="none" strokeLinecap="round" /></>;
    case "rocket": return <><path d="M32 12 Q42 22 40 40 H24 Q22 22 32 12z" fill={fg} /><circle cx="32" cy="27" r="4" fill="#fff" /><path d="M24 40 l-5 7 h8z M40 40 l5 7 h-8z" fill={fg} /></>;
    case "map": return <><path d="M16 20 L26 16 L38 20 L48 16 V44 L38 48 L26 44 L16 48z" fill={fg} /><path d="M26 16 V44 M38 20 V48" stroke="#fff" strokeWidth="2" /><path d="M30 30 l4 4 m0 -4 l-4 4" stroke="#fff" strokeWidth="2" /></>;
    case "crystal": return <><path d="M32 12 L44 26 L32 52 L20 26z" fill={fg} /><path d="M20 26 h24 M32 12 v40" stroke="#fff" strokeWidth="1.5" opacity=".7" /></>;
  }
}

export function Avatar({ id, size = 40, label }: { id: string; size?: number; label?: string }) {
  const aid = (id in C ? id : "compass") as AvatarId;
  const [fg, bg] = C[aid];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={label ? "img" : "presentation"} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="32" cy="32" r="31" fill={bg} stroke={fg} strokeWidth="2" />
      <Glyph id={aid} fg={fg} />
    </svg>
  );
}
