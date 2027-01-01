import "server-only";
import { query } from "./db";
import { getActor, type Actor } from "./auth";
import { Forbidden, NotFound, Unauthorized } from "./http";

export async function requireActor(req: Request): Promise<Actor> {
  const a = await getActor(req);
  if (!a) throw new Unauthorized();
  return a;
}

export async function requireStudent(req: Request): Promise<Actor & { profileId: string }> {
  const a = await requireActor(req);
  if (!a.profileId || !(a.role === "student" || (a.role === "guardian" && a.sandbox))) throw new Forbidden();
  return a as Actor & { profileId: string };
}

export async function requireGuardian(req: Request): Promise<Actor> {
  const a = await requireActor(req);
  if (a.role !== "guardian") throw new Forbidden();
  return a;
}

/** The super admin (a guardian account with the admin flag). Anyone else gets 403. */
export async function requireAdmin(req: Request): Promise<Actor> {
  const a = await requireGuardian(req);
  if (!a.isAdmin) throw new Forbidden();
  return a;
}

/** Guardian of the family owning profileId. A profile outside the family is indistinguishable from a missing one (404). */
export async function requireGuardianOf(req: Request, profileId: string): Promise<Actor> {
  const a = await requireGuardian(req);
  if (!/^[0-9a-f-]{36}$/i.test(profileId)) throw new NotFound();
  const [p] = await query("SELECT 1 FROM profiles WHERE id = $1 AND family_id = $2 AND NOT sandbox", [profileId, a.familyId]);
  if (!p) throw new NotFound();
  return a;
}

export const REAUTH_MINUTES = 10;
export function requireRecentAuth(actor: Actor, minutes = REAUTH_MINUTES, now = Date.now()): void {
  if (now - Date.parse(actor.recentAuthAt) > minutes * 60_000) throw new Unauthorized("Escribe tu contraseña otra vez para continuar.", "reauth_required");
}
