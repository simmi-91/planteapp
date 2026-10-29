import { and, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { events, schedules } from '../db/schema';
import { restorePlantChanges, type Changes } from '../lib/lifecycle';
import { idSchema, jsonBody } from '../lib/validate';

const undoSchema = z.object({ eventIds: z.array(idSchema).min(1).max(500) });

// learnedFactor finnes bare når «Var jorden tørr?» ble besvart etter vanningen
type ScheduleState = { scheduleId?: string; dueOn: string | null; snoozedUntil: string | null; learnedFactor?: string };

export const eventRoutes = new Hono<AuthEnv>().post('/undo', async (c) => {
  const parsed = undoSchema.safeParse(await jsonBody(c.req));
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  const userId = c.get('user').id;
  const ids = [...new Set(parsed.data.eventIds)];

  const done = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(events)
      .where(and(eq(events.userId, userId), inArray(events.id, ids)));
    if (rows.length !== ids.length) return false;
    for (const e of rows) {
      // F.eks. vekk-opp fra I dag som vekket planten
      await restorePlantChanges(tx, userId, e.plantId, e.changes as Changes | null);
      const from = e.changes?.schedule?.from as ScheduleState | undefined;
      if (!from) continue;
      // Eldre hendelser uten scheduleId: finn planens rad via plante + type
      const where = from.scheduleId
        ? eq(schedules.id, from.scheduleId)
        : and(eq(schedules.plantId, e.plantId), eq(schedules.taskType, e.type as typeof schedules.$inferSelect.taskType), eq(schedules.customLabel, ''));
      await tx
        .update(schedules)
        .set({ dueOn: from.dueOn, snoozedUntil: from.snoozedUntil, ...(from.learnedFactor && { learnedFactor: from.learnedFactor }) })
        .where(and(eq(schedules.userId, userId), where));
    }
    await tx.delete(events).where(and(eq(events.userId, userId), inArray(events.id, ids)));
    return true;
  });
  if (!done) return c.json({ error: 'Fant ikke hendelsen' }, 404);
  return c.json({ ok: true as const });
});
