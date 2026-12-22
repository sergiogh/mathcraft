import { z } from "zod";
import { api } from "@/server/http";
import { requireGuardianOf } from "@/server/access";
import { pool } from "@/server/db";
import { addNote, listNotes } from "@/server/services/guardian";

export const GET = api(async (req, ctx) => { await requireGuardianOf(req, ctx.params.id!); return listNotes(pool(), ctx.params.id!); });
export const POST = api(async (req, ctx) => {
  const a = await requireGuardianOf(req, ctx.params.id!);
  const { text } = await ctx.body(z.object({ text: z.string().trim().min(1).max(2000) }));
  return addNote(pool(), a, ctx.params.id!, text);
});
