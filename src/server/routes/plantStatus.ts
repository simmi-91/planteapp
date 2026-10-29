import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { events, plants } from '../db/schema';
import { userToday } from '../lib/due';
import { applyPlantChanges, setWakeSchedule, wakePlant, type Changes, type Plant, type Tx } from '../lib/lifecycle';
import { dateSchema, jsonBody, UUID_RE } from '../lib/validate';

// Arkiv og dvale: POST /plants/:id/archive | unarchive | dormancy | wake.
// Hver endring logges som milepæl med før/etter, så sletting av milepælen kan sette planten tilbake.

const baseSchema = z.object({
  date: dateSchema.optional(),
  note: z.string().trim().max(5000).nullable().optional(),
});
const archiveSchema = baseSchema.strict();
const dormancySchema = baseSchema.extend({ wakeUpOn: dateSchema.nullable() }).strict();

async function ownPlant(userId: string, id: string) {
  if (!UUID_RE.test(id)) return null;
  const [p] = await db.select().from(plants).where(and(eq(plants.id, id), eq(plants.userId, userId)));
  return p ?? null;
}

async function logMilestone(tx: Tx, plant: Plant, type: string, occurredOn: string, note: string | null, changes: Changes) {
  const id = randomUUID();
  await tx.insert(events).values({
    id,
    userId: plant.userId,
    plantId: plant.id,
    kind: 'milepæl',
    type,
    occurredOn,
    note,
    changes: Object.keys(changes).length ? changes : null,
    source: 'app',
  });
  return id;
}

/** Felles: finn planten, valider body og dato (ikke frem i tid) */
async function prepare<S extends z.ZodType>(c: Context<AuthEnv>, schema: S) {
  const userId = c.get('user').id;
  const plant = await ownPlant(userId, c.req.param('id') ?? '');
  if (!plant) return { error: 'Fant ikke planten', status: 404 as const };
  const parsed = schema.safeParse((await jsonBody(c.req)) ?? {});
  if (!parsed.success) return { error: parsed.error.issues, status: 400 as const };
  const today = await userToday(userId);
  const body = parsed.data as z.infer<S> & { date?: string; note?: string | null };
  const date = body.date ?? today;
  if (date > today) return { error: 'Datoen kan ikke være frem i tid', status: 400 as const };
  return { userId, plant, body, date, today, note: body.note || null };
}

export const plantStatusRoutes = new Hono<AuthEnv>()
  // Ferie / vanningssystem: ingen vanning på I dag. Ingen milepæl, bryteren er enkel å snu.
  .post('/vacation', async (c) => {
    const parsed = z.object({ on: z.boolean() }).strict().safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id') ?? '');
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    await db.update(plants).set({ onVacation: parsed.data.on }).where(and(eq(plants.id, plant.id), eq(plants.userId, userId)));
    return c.json({ onVacation: parsed.data.on });
  })
  .post('/archive', async (c) => {
    const r = await prepare(c, archiveSchema);
    if ('error' in r) return c.json({ error: r.error }, r.status);
    if (r.plant.archivedAt) return c.json({ error: 'Planten er allerede arkivert' }, 400);
    const eventId = await db.transaction(async (tx) => {
      const changes = await applyPlantChanges(tx, r.plant, { archivedAt: new Date(`${r.date}T12:00:00Z`), archiveNote: r.note });
      return logMilestone(tx, r.plant, 'arkivert', r.date, r.note, changes);
    });
    return c.json({ eventId }, 201);
  })
  .post('/unarchive', async (c) => {
    const r = await prepare(c, archiveSchema);
    if ('error' in r) return c.json({ error: r.error }, r.status);
    if (!r.plant.archivedAt) return c.json({ error: 'Planten er ikke arkivert' }, 400);
    const eventId = await db.transaction(async (tx) => {
      const changes = await applyPlantChanges(tx, r.plant, { archivedAt: null, archiveNote: null });
      return logMilestone(tx, r.plant, 'gjenopprettet', r.date, r.note, changes);
    });
    return c.json({ eventId }, 201);
  })
  .post('/dormancy', async (c) => {
    const r = await prepare(c, dormancySchema);
    if ('error' in r) return c.json({ error: r.error }, r.status);
    if (r.plant.archivedAt) return c.json({ error: 'Planten er arkivert' }, 400);
    if (r.plant.status === 'dvale') return c.json({ error: 'Planten er allerede i dvale' }, 400);
    const wakeUpOn = r.body.wakeUpOn;
    if (wakeUpOn && wakeUpOn <= r.today) return c.json({ error: 'Vekk-opp-datoen må være frem i tid' }, 400);
    const eventId = await db.transaction(async (tx) => {
      const changes = await applyPlantChanges(tx, r.plant, { status: 'dvale', wakeUpOn });
      // Vekk-opp-planen gir «Vekk opp» på I dag på datoen
      const schedule = await setWakeSchedule(tx, r.userId, r.plant.id, wakeUpOn);
      if (schedule) changes.schedule = schedule;
      return logMilestone(tx, r.plant, 'dvale', r.date, r.note, changes);
    });
    return c.json({ eventId }, 201);
  })
  .post('/wake', async (c) => {
    const r = await prepare(c, archiveSchema);
    if ('error' in r) return c.json({ error: r.error }, r.status);
    if (r.plant.status !== 'dvale') return c.json({ error: 'Planten er ikke i dvale' }, 400);
    const eventId = await db.transaction(async (tx) => {
      const changes = await wakePlant(tx, r.userId, r.plant.id);
      const schedule = await setWakeSchedule(tx, r.userId, r.plant.id, null);
      if (schedule) changes.schedule = schedule;
      return logMilestone(tx, r.plant, 'våknet', r.date, r.note, changes);
    });
    return c.json({ eventId }, 201);
  });
