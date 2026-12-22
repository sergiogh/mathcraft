import Link from "next/link";
import type { ReactNode } from "react";
import { requireStudentPage } from "@/server/page-auth";
import { query } from "@/server/db";
import { levelFromXp, rankFor } from "@/engine/xp";
import { computeStreak } from "@/engine/streak";
import { localDate } from "@/engine/time";
import { loadDays } from "@/server/services/progress-shared";
import { pool } from "@/server/db";
import { Avatar } from "@/ui/brand/Avatar";
import { Tabs } from "@/ui/shell/Tabs";
import { SwRegister } from "@/client/SwRegister";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: ReactNode }) {
  const a = await requireStudentPage();
  const [p] = await query<{ alias: string; avatar_id: string }>("SELECT alias, avatar_id FROM profiles WHERE id = $1", [a.profileId]);
  const xp = Number((await query<{ n: string }>("SELECT COALESCE(sum(points),0) n FROM xp_events WHERE profile_id = $1", [a.profileId]))[0]!.n);
  const streak = computeStreak(await loadDays(pool(), a.profileId), localDate(new Date().toISOString(), a.tz));
  const level = levelFromXp(xp);
  return (
    <div className="shell" data-user={a.userId}>
      <header className="topbar">
        <Link href="/profile" className="who" aria-label={`${p!.alias}, abrir perfil`}>
          <Avatar id={p!.avatar_id} size={38} /> <span>{p!.alias}</span>
        </Link>
        <div className="stats">
          <span className="pill" title={`${xp} XP`}>Nv {level} · {rankFor(level).name}</span>
          <span className="pill teal" aria-label={`Racha de ${streak.current} ${streak.current === 1 ? "día" : "días"}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" /><path d="M12 5 l3 7 -3 7 -3 -7z" fill="currentColor" /></svg>
            {streak.current}
          </span>
        </div>
      </header>
      {a.sandbox && (
        <p className="sandbox-banner" role="note">Práctica del tutor: tus resultados son privados. <Link href="/guardian">Volver a la consola del tutor</Link></p>
      )}
      {children}
      <Tabs />
      <SwRegister userId={a.userId} />
    </div>
  );
}
