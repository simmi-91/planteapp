import { and, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { fertilizers, schedules } from '../db/schema';
import { heatPlaces } from '../lib/climateSummary';
import { dormancySuggestions } from '../lib/dormancy';
import { bulkCare, completeSchedules, learnFromAnswer, ownSchedules, snoozeSchedules } from '../lib/care';
import { addDays, dueTasks, userToday } from '../lib/due';
import { factorText, LEARN_MAX, LEARN_MIN } from '../lib/learning';
import { skipSuggestionsFor } from '../lib/skip';
import { vacationInfo } from '../lib/vacation';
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

const bulkSchema = z.object({
  plantIds: z.array(idSchema).min(1).max(500),
  taskType: z.enum(['vanning', 'gjødsling', 'dusjing', 'egen']),
  customLabel: z.string().trim().max(120).optional(),
  occurredOn: dateSchema.optional(),
  fertilizerId: idSchema.nullable().optional(),
});

const snoozeSchema = z.object({
  scheduleIds: z.array(idSchema).min(1).max(500),
  days: z.number().int().min(1).max(365).optional(),
  // Egen dato (samle oppgaver). Går foran `days`.
  until: dateSchema.optional(),
});

const learnSchema = z.object({
  scheduleId: idSchema,
  eventId: idSchema.optional(),
  // tørr / ikke-tørr: svar på «Var jorden tørr?» etter tidlig vanning. fuktig: «Er jorden fortsatt fuktig?» etter utsett.
  answer: z.enum(['tørr', 'ikke-tørr', 'fuktig']),
});

const unsnoozeSchema = z.object({
  previous: z
    .array(
      z.object({
        scheduleId: idSchema,
        snoozedUntil: dateSchema.nullable(),
        // Satt når «Er jorden fortsatt fuktig?» ble besvart etter utsettet: angre tar læringen tilbake også
        learnedFactor: z.number().min(LEARN_MIN).max(LEARN_MAX).optional(),
      }),
    )
    .min(1)
    .max(500),
});

// Forslaget om å slå av planer som alltid hoppes over: slå av, angre (slå på igjen) eller behold planen
const skipPlanSchema = z.object({ scheduleIds: z.array(idSchema).min(1).max(500), action: z.enum(['disable', 'enable', 'keep']) }).strict();

export const taskRoutes = new Hono<AuthEnv>()
  .get('/', async (c) => {
    const days = daysQuery.safeParse(c.req.query('days'));
    if (!days.success) return c.json({ error: days.error.issues }, 400);
    const userId = c.get('user').id;
    const today = await userToday(userId);
    const tasks = await dueTasks(userId, today, addDays(today, days.data));
    const [vacation, heat, suggestions, skipped] = await Promise.all([
      vacationInfo(userId, today),
      heatPlaces(userId, today),
      dormancySuggestions(userId, today).catch(() => []), // forslag er et tillegg, aldri en grunn til å miste oppgavene
      skipSuggestionsFor(userId, today).catch(() => []),
    ]);
    return c.json({ today, tasks, ...vacation, heat, dormancySuggestions: suggestions, skipSuggestions: skipped });
  })
  .post('/skip-plans', async (c) => {
    const parsed = skipPlanSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const { scheduleIds, action } = parsed.data;
    if (!(await ownSchedules(userId, scheduleIds))) return c.json({ error: 'Fant ikke alle oppgavene' }, 404);
    const set = action === 'keep' ? { skipNoticeFrom: await userToday(userId) } : { enabled: action === 'enable' };
    await db.update(schedules).set(set).where(and(eq(schedules.userId, userId), inArray(schedules.id, scheduleIds)));
    return c.json({ ok: true });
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
  .post('/bulk', async (c) => {
    const parsed = bulkSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const { plantIds, ...opts } = parsed.data;
    if (opts.taskType === 'egen' && !opts.customLabel) return c.json({ error: 'Mangler tekst' }, 400);
    const userId = c.get('user').id;
    if (opts.fertilizerId) {
      const [f] = await db
        .select({ id: fertilizers.id })
        .from(fertilizers)
        .where(and(eq(fertilizers.userId, userId), eq(fertilizers.id, opts.fertilizerId)));
      if (!f) return c.json({ error: 'Ukjent gjødsel' }, 400);
    }
    const eventIds = await bulkCare(userId, plantIds, opts);
    if (!eventIds) return c.json({ error: 'Fant ikke planten' }, 404);
    return c.json({ eventIds });
  })
  .post('/snooze', async (c) => {
    const parsed = snoozeSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const own = await ownSchedules(userId, parsed.data.scheduleIds);
    if (!own) return c.json({ error: 'Fant ikke oppgaven' }, 404);
    if (parsed.data.until && parsed.data.until <= (await userToday(userId))) return c.json({ error: 'Datoen må være frem i tid' }, 400);
    const { until, previous } = await snoozeSchedules(userId, own, parsed.data.days, parsed.data.until);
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
          .set({ snoozedUntil: p.snoozedUntil, ...(p.learnedFactor !== undefined && { learnedFactor: factorText(p.learnedFactor) }) })
          .where(and(eq(schedules.id, p.scheduleId), eq(schedules.userId, userId)));
      }
    });
    return c.json({ ok: true as const });
  })
  .post('/learn', async (c) => {
    const parsed = learnSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const { scheduleId, eventId, answer } = parsed.data;
    const result = await learnFromAnswer(c.get('user').id, scheduleId, answer, eventId);
    if ('error' in result) return c.json({ error: result.error }, result.status);
    return c.json(result);
  });
