import Link from "next/link";
import type { ReactNode } from "react";
import { requireGuardianPage } from "@/server/page-auth";
import { GuardianSignOut } from "@/ui/shell/GuardianSignOut";
import { PracticeLink } from "@/ui/guardian/Practice";

export const dynamic = "force-dynamic";

export default async function GuardianLayout({ children }: { children: ReactNode }) {
  const a = await requireGuardianPage();
  return (
    <div className="shell guardian">
      <header className="topbar">
        <Link href="/guardian" className="who"><span>MathQuest · Tutor</span></Link>
        <nav aria-label="Consola del tutor" className="row">
          <Link href="/guardian">Grupo</Link>
          <Link href="/guardian/papers">Exámenes</Link>
          <Link href="/guardian/assignments">Tareas</Link>
          <Link href="/guardian/settings">Ajustes</Link>
          {a.isAdmin && <Link href="/admin">Admin</Link>}
          <PracticeLink />
          <GuardianSignOut email={a.email} />
        </nav>
      </header>
      {children}
    </div>
  );
}
