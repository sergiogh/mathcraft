import { requireStudentPage } from "@/server/page-auth";
import { pool } from "@/server/db";
import { withTx } from "@/server/tx";
import { leaderboard } from "@/server/services/gamification";
import { racesView } from "@/server/services/races";
import { RaceBoard } from "@/ui/group/RaceBoard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mi grupo" };

export default async function GroupPage() {
  const a = await requireStudentPage();
  const view = await withTx((c) => racesView(c, a));
  const board = await leaderboard(pool(), a, { scope: "family" });
  return (
    <main className="page grid">
      <div><h1 style={{ marginBottom: 0 }}>Mi grupo</h1><p className="muted" style={{ margin: 0 }}>{view.group}</p></div>
      <RaceBoard view={view} />
      {board.visible && board.xp.length > 0 && (
        <section className="card grid" aria-labelledby="week-h">
          <h2 id="week-h" style={{ margin: 0 }}>XP de esta semana</h2>
          <table className="data"><caption className="sr-only">Clasificación del grupo por XP esta semana</caption>
            <thead><tr><th>#</th><th>Nombre</th><th>XP</th></tr></thead>
            <tbody>{board.xp.map((r, i) => <tr key={i}><td>{r.rank}</td><td>{r.alias}{r.me ? " (tú)" : ""}</td><td>{r.xp}</td></tr>)}</tbody>
          </table>
        </section>
      )}
    </main>
  );
}
