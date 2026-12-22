import "server-only";
import type { Queryable } from "./db";
import type { Actor } from "./auth";

/** Record a guardian action. Never stores content, only action and resource id. */
export async function audit(c: Queryable, actor: Actor, action: string, resourceId: string | null = null): Promise<void> {
  await c.query("INSERT INTO audit_events(family_id, actor_id, action, resource_id) VALUES ($1, $2, $3, $4)", [actor.familyId, actor.userId, action, resourceId]);
}
