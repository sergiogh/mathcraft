import "server-only";
import type { PoolClient } from "pg";
import { z } from "zod";
import type { Queryable } from "../db";
import type { Actor } from "../auth";
import { emailSchema } from "../auth";
import { Conflict, NotFound } from "../http";
import { createSetupToken } from "../tokens";
import { setupLink } from "../bootstrap";
import { cancelOpenRaces } from "./races";

/** Admin actions are audited in the group they touch, so each tutor can see what changed in theirs. */
const auditIn = (c: Queryable, actor: Actor, familyId: string, action: string, resourceId: string) =>
  c.query("INSERT INTO audit_events(family_id, actor_id, action, resource_id) VALUES ($1, $2, $3, $4)", [familyId, actor.userId, action, resourceId]);

export const groupName = z.string().trim().min(1).max(40);

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function listGroups(c: Queryable) {
  const groups = (await c.query<{ id: string; name: string; created_at: Date }>("SELECT id, name, created_at FROM families ORDER BY created_at")).rows;
  const tutors = (await c.query<{ id: string; family_id: string; email: string; active: boolean; is_admin: boolean }>(
    "SELECT id, family_id, email, password_hash IS NOT NULL active, is_admin FROM users WHERE role = 'guardian' AND disabled_at IS NULL ORDER BY created_at")).rows;
  const students = (await c.query<{ id: string; family_id: string; alias: string }>(
    "SELECT p.id, p.family_id, p.alias FROM profiles p WHERE NOT p.sandbox ORDER BY p.alias")).rows;
  return {
    groups: groups.map((g) => ({
      id: g.id, name: g.name, createdAt: g.created_at.toISOString(),
      tutors: tutors.filter((t) => t.family_id === g.id).map((t) => ({ userId: t.id, email: t.email, active: t.active, admin: t.is_admin })),
      students: students.filter((s) => s.family_id === g.id).map((s) => ({ profileId: s.id, alias: s.alias })),
    })),
  };
}

async function insertTutor(c: PoolClient, emailRaw: string, familyId: string) {
  const email = emailSchema.parse(emailRaw);
  if ((await c.query("SELECT 1 FROM users WHERE email = $1", [email])).rowCount) throw new Conflict("Ya existe una cuenta con este correo.", "email_taken");
  const u = await c.query<{ id: string }>("INSERT INTO users(email, role, family_id) VALUES ($1, 'guardian', $2) RETURNING id", [email, familyId]);
  return { userId: u.rows[0]!.id, link: setupLink(await createSetupToken(c, u.rows[0]!.id, "setup")) };
}

/** A new group (same time zone as the admin's) with its first tutor; returns the tutor's one-time setup link. */
export async function createGroup(c: PoolClient, actor: Actor, name: string, tutorEmail: string) {
  const tz = (await c.query<{ timezone: string }>("SELECT timezone FROM families WHERE id = $1", [actor.familyId])).rows[0]!.timezone;
  const f = await c.query<{ id: string }>("INSERT INTO families(name, timezone) VALUES ($1, $2) RETURNING id", [name, tz]);
  const groupId = f.rows[0]!.id;
  const t = await insertTutor(c, tutorEmail, groupId);
  await auditIn(c, actor, groupId, "admin.group_created", groupId);
  await auditIn(c, actor, groupId, "admin.tutor_created", t.userId);
  return { groupId, ...t };
}

async function groupExists(c: Queryable, groupId: string) {
  if (!isUuid(groupId) || !(await c.query("SELECT 1 FROM families WHERE id = $1", [groupId])).rowCount) throw new NotFound("Grupo desconocido.");
}

export async function addTutor(c: PoolClient, actor: Actor, groupId: string, email: string) {
  await groupExists(c, groupId);
  const t = await insertTutor(c, email, groupId);
  await auditIn(c, actor, groupId, "admin.tutor_created", t.userId);
  return t;
}

export async function renameGroup(c: PoolClient, actor: Actor, groupId: string, name: string) {
  await groupExists(c, groupId);
  await c.query("UPDATE families SET name = $2 WHERE id = $1", [groupId, name]);
  await auditIn(c, actor, groupId, "admin.group_renamed", groupId);
  return { id: groupId, name };
}

/** New one-time link for a tutor: setup if they never signed in, otherwise a password reset. Never for an admin account (that would be a takeover). */
export async function tutorLink(c: PoolClient, actor: Actor, userId: string) {
  if (!isUuid(userId)) throw new NotFound();
  const u = (await c.query<{ id: string; family_id: string; password_hash: string | null }>(
    "SELECT id, family_id, password_hash FROM users WHERE id = $1 AND role = 'guardian' AND NOT is_admin", [userId])).rows[0];
  if (!u) throw new NotFound();
  const purpose = u.password_hash ? "reset" : "setup";
  await auditIn(c, actor, u.family_id, `admin.tutor_${purpose}_link`, u.id);
  return { link: setupLink(await createSetupToken(c, u.id, purpose)), purpose };
}

/**
 * Move a student to another group. Their history moves with them (the new tutor sees it).
 * Whatever belonged to the old group stops: open assignments and open races are cancelled, an open exam is abandoned.
 */
export async function moveStudent(c: PoolClient, actor: Actor, profileId: string, groupId: string) {
  if (!isUuid(profileId)) throw new NotFound();
  const p = (await c.query<{ family_id: string }>("SELECT family_id FROM profiles WHERE id = $1 AND NOT sandbox FOR UPDATE", [profileId])).rows[0];
  if (!p) throw new NotFound();
  await groupExists(c, groupId);
  if (p.family_id === groupId) throw new Conflict("Este estudiante ya está en ese grupo.", "same_group");
  await c.query("UPDATE profiles SET family_id = $2 WHERE id = $1", [profileId, groupId]);
  await c.query("UPDATE users SET family_id = $2 WHERE profile_id = $1", [profileId, groupId]);
  await c.query("UPDATE assignments SET state = 'cancelled' WHERE profile_id = $1 AND state = 'open'", [profileId]);
  // An exam left open may be the old group's own paper: it must not be finished into the new group's history.
  await c.query("UPDATE sessions SET state = 'abandoned' WHERE profile_id = $1 AND mode = 'exam' AND state IN ('new','in_progress','paused')", [profileId]);
  await cancelOpenRaces(c, profileId);
  await auditIn(c, actor, p.family_id, "admin.student_moved_out", profileId);
  await auditIn(c, actor, groupId, "admin.student_moved_in", profileId);
  return { profileId, groupId };
}
