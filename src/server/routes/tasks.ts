import { and, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { fertilizers, schedules } from '../db/schema';
import { completeSchedules, ownSchedules, snoozeSchedules } from '../lib/care';
import { addDays, dueTasks, userToday } from '../lib/due';
import { dateSchema, idSchema, jsonBody } from '../lib/validate';

const daysQuery = z.coerce.number().int().min(0).max(366).default(14);

const doneSchema = z.object({
  items: z
    .array(
      z.object({
        scheduleId: idSchema,
        occurredOn: dateSchema.optional(),
        note: z.string().max(5000).optional(),
        fertilizerId: idSchema.nullable().optional(),
      }),
    )
    .min(1)
    .max(500),
  outcome: z.enum(['utført', 'hoppet-over']).optional(),
});

const snoozeSchema = z.object({
  scheduleIds: z.array(idSchema).min(1).max(500),
  days: z.number().int().min(1).max(365).optional(),
});

const unsnoozeSchema = z.object({
  previous: z.array(z.object({ scheduleId: idSchema, snoozedUntil: dateSchema.nullable() })).min(1).max(500),
});

export const taskRoutes = new Hono<AuthEnv>()
  .get('/', async (c) => {
    const days = daysQuery.safeParse(c.req.query('days'));
    if (!days.success) return c.json({ error: days.error.issues }, 400);
    const userId = c.get('user').id;
    const today = await userToday(userId);
    return c.json({ today, tasks: await dueTasks(userId, today, addDays(today, days.data)) });
  })
  .post('/done', async (c) => {
    const parsed = doneSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const { items, outcome = 'utført' } = parsed.data;
    // Samme schedule to ganger gjør angre tvetydig
    if (new Set(items.map((i) => i.scheduleId)).size !== items.length) {
      return c.json({ error: 'Samme oppgave er med flere ganger' }, 400);
    }
    const userId = c.get('user').id;
    const own = await ownSchedules(userId, items.map((i) => i.scheduleId));
    if (!own) return c.json({ error: 'Fant ikke oppgaven' }, 404);

    const fertIds = [...new Set(items.map((i) => i.fertilizerId).filter((f): f is string => !!f))];
    if (fertIds.length) {
      const found = await db
        .select({ id: fertilizers.id })
        .from(fertilizers)
        .where(and(eq(fertilizers.userId, userId), inArray(fertilizers.id, fertIds)));
      if (found.length !== fertIds.length) return c.json({ error: 'Ukjent gjødsel' }, 400);
    }

    const eventIds = await completeSchedules(userId, own, items, outcome, 'app');
    return c.json({ eventIds });
  })
  .post('/snooze', async (c) => {
    const parsed = snoozeSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const own = await ownSchedules(userId, parsed.data.scheduleIds);
    if (!own) return c.json({ error: 'Fant ikke oppgaven' }, 404);
    const { until, previous } = await snoozeSchedules(userId, own, parsed.data.days);
    return c.json({ until, previous });
  })
  .post('/unsnooze', async (c) => {
    const parsed = unsnoozeSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const own = await ownSchedules(userId, parsed.data.previous.map((p) => p.scheduleId));
    if (!own) return c.json({ error: 'Fant ikke oppgaven' }, 404);
    await db.transaction(async (tx) => {
      for (const p of parsed.data.previous) {
        await tx
          .update(schedules)
          .set({ snoozedUntil: p.snoozedUntil })
          .where(and(eq(schedules.id, p.scheduleId), eq(schedules.userId, userId)));
      }
    });
    return c.json({ ok: true as const });
  });
