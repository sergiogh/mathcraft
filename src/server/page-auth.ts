import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { COOKIE, getActor, type Actor } from "./auth";
import { query } from "./db";

/** Resolve the actor for a server-rendered page from the session cookie. */
export async function pageActor(): Promise<Actor | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return getActor(new Request("http://local/", { headers: { cookie: `${COOKIE}=${token}` } }));
}

export async function requireStudentPage(): Promise<Actor & { profileId: string }> {
  const a = await pageActor();
  if (!a) redirect("/login");
  if (!a.profileId || !(a.role === "student" || (a.role === "guardian" && a.sandbox))) redirect("/guardian");
  return a as Actor & { profileId: string };
}

export async function requireGuardianPage(): Promise<Actor> {
  const a = await pageActor();
  if (!a) redirect("/login");
  if (a.role !== "guardian") redirect("/today");
  return a;
}

/** Guardian page scoped to one profile of their own family; anything else is a 404. */
export async function requireGuardianOfPage(profileId: string): Promise<Actor> {
  const a = await requireGuardianPage();
  if (!/^[0-9a-f-]{36}$/i.test(profileId)) notFound();
  const [p] = await query("SELECT 1 FROM profiles WHERE id = $1 AND family_id = $2 AND NOT sandbox", [profileId, a.familyId]);
  if (!p) notFound();
  return a;
}
