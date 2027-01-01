"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/today", label: "Hoy", d: "M4 11 L12 4 L20 11 V20 H14 V14 H10 V20 H4z" },
  { href: "/train", label: "Entrenar", d: "M3 17 Q8 9 12 13 Q16 17 21 7 M17 7 H21 V11" },
  { href: "/challenges", label: "Retos", d: "M7 4 H17 V9 A5 5 0 0 1 7 9z M12 14 V18 M8 20 H16 M7 6 H3 Q3 10 7 10 M17 6 H21 Q21 10 17 10" },
  { href: "/group", label: "Grupo", d: "M9 11 A3.5 3.5 0 1 0 9 4 A3.5 3.5 0 1 0 9 11 M2.5 20 Q2.5 14 9 14 Q15.5 14 15.5 20 M16 4.3 A3.5 3.5 0 0 1 16 10.7 M18 14.2 Q21.5 15 21.5 20" },
  { href: "/progress", label: "Progreso", d: "M4 20 V10 M10 20 V4 M16 20 V13 M22 20 H2" },
];

export function Tabs() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Principal">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={path.startsWith(t.href) ? "page" : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.d} /></svg>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
