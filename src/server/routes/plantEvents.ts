import { randomUUID } from 'node:crypto';
import { and, desc, eq, gt, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { events, photos, plants, pots, schedules, tempAdjustments, zones } from '../db/schema';
import { restoreAiPlan } from '../lib/aiPlanStore';
import { addDays, userToday } from '../lib/due';
import { applyPlantChanges, restorePlantChanges, type Changes, type ScheduleState, type Tx } from '../lib/lifecycle';
import { MILESTONE_ADJUSTMENTS, MILESTONE_TYPES, POT_MATERIALS } from '../lib/milestones';
import { dateSchema, idSchema, jsonBody, UUID_RE } from '../lib/validate';

// Milepæler på én plante: POST /plants/:id/events, PATCH og DELETE /plants/:id/events/:eventId.
// Stell (fra I dag) kan bare slettes herfra.


const plantSet = z
  .object({
    zoneId: idSchema.nullable(),
    potId: idSchema.nullable(),
    potDiameterCm: z.number().int().min(1).max(1000).nullable(),
    potMaterial: z.enum(POT_MATERIALS).nullable(),
    hasDrainage: z.boolean().nullable(),
    soil: z.string().trim().max(40).nullable(),
    inGround: z.boolean(),
  })
  .partial()
  .strict();

const actionsSchema = z.array(z.string().trim().min(1).max(40)).max(20).nullable();
const noteSchema = z.string().max(5000).nullable();

const createSchema = z
  .object({
    // En kjent mal, eller egen type (fritekst)
    type: z.string().trim().min(1).max(40),
    occurredOn: dateSchema,
    datePrecision: z.enum(['day', 'month']).default('day'),
    note: noteSchema.optional(),
    actions: actionsSchema.optional(),
    set: plantSet.optional(),
  })
  .strict();

const patchSchema = z
  .object({
    type: z.string().trim().min(1).max(40).optional(),
    occurredOn: dateSchema.optional(),
    datePrecision: z.enum(['day', 'month']).optional(),
    note: noteSchema.optional(),
    actions: actionsSchema.optional(),
  })
  .strict();

const isTemplate = (t: string) => (MILESTONE_TYPES as readonly string[]).includes(t);

/** Månedspresisjon lagres som den 1. i måneden */
const normDate = (date: string, precision: 'day' | 'month') => (precision === 'month' ? `${date.slice(0, 7)}-01` : date);

async function ownPlant(userId: string, id: string) {
  if (!UUID_RE.test(id)) return null;
  const [p] = await db.select().from(plants).where(and(eq(plants.id, id), eq(plants.userId, userId)));
  return p ?? null;
}

/** Sjekker at sone og potte tilhører brukeren */
async function validRefs(userId: string, set: z.infer<typeof plantSet>) {
  if (set.zoneId) {
    const [z] = await db.select({ id: zones.id }).from(zones).where(and(eq(zones.id, set.zoneId), eq(zones.userId, userId)));
    if (!z) return 'Ukjent sone';
  }
  if (set.potId) {
    const [p] = await db.select({ id: pots.id }).from(pots).where(and(eq(pots.id, set.potId), eq(pots.userId, userId)));
    if (!p) return 'Ukjent potte';
  }
  return null;
}

/** Lager midlertidige justeringer for malen, fra hendelsens dato. Utløpte hoppes over. */
async function addAdjustments(tx: Tx, userId: string, plantId: string, eventId: string, type: string, occurredOn: string, today: string) {
  const rules = MILESTONE_ADJUSTMENTS[type] ?? [];
  if (!rules.length) return;
  const own = await tx
    .select({ taskType: schedules.taskType })
    .from(schedules)
    .where(and(eq(schedules.plantId, plantId), eq(schedules.userId, userId), eq(schedules.enabled, true)));
  const types = new Set(own.map((s) => s.taskType));
  for (const r of rules) {
    const endsOn = addDays(occurredOn, r.days);
    // Bare for oppgaver planten faktisk har
    if (endsOn < today || !types.has(r.taskType)) continue;
    await tx.insert(tempAdjustments).values({
      id: randomUUID(),
      userId,
      plantId,
      eventId,
      taskType: r.taskType,
      factor: r.factor.toFixed(2),
      reason: r.reason,
      endsOn,
    });
  }
}

export const plantEventRoutes = new Hono<AuthEnv>()
  .post('/', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id') ?? '');
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const parsed = createSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const { type, datePrecision, note, actions, set = {} } = parsed.data;
    const occurredOn = normDate(parsed.data.occurredOn, datePrecision);
    const today = await userToday(userId);
    if (occurredOn > today) return c.json({ error: 'Datoen kan ikke være frem i tid' }, 400);
    const refError = await validRefs(userId, set);
    if (refError) return c.json({ error: refError }, 400);

    const id = randomUUID();
    const changes = await db.transaction(async (tx) => {
      // Bare felt som faktisk endres havner i changes
      const changes: Changes = await applyPlantChanges(tx, plant, { ...set, ...(set.soil === '' && { soil: null }) });
      // Ompottet fullfører en planlagt ompotting
      if (type === 'ompottet') {
        const [s] = await tx
          .select()
          .from(schedules)
          .where(and(eq(schedules.plantId, plant.id), eq(schedules.userId, userId), eq(schedules.taskType, 'ompotting'), eq(schedules.enabled, true)));
        if (s?.dueOn) {
          changes.schedule = {
            from: { scheduleId: s.id, dueOn: s.dueOn, snoozedUntil: s.snoozedUntil },
            to: { scheduleId: s.id, dueOn: null, snoozedUntil: null },
          };
          await tx.update(schedules).set({ dueOn: null, snoozedUntil: null }).where(eq(schedules.id, s.id));
        }
      }
      await tx.insert(events).values({
        id,
        userId,
        plantId: plant.id,
        kind: 'milepæl',
        type,
        actions: actions?.length ? actions : null,
        occurredOn,
        datePrecision,
        note: note?.trim() || null,
        changes: Object.keys(changes).length ? changes : null,
        source: 'app',
      });
      await addAdjustments(tx, userId, plant.id, id, type, occurredOn, today);
      return changes;
    });
    return c.json({ eventId: id, changes }, 201);
  })
  .patch('/:eventId', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id') ?? '');
    const eventId = c.req.param('eventId');
    if (!plant || !UUID_RE.test(eventId)) return c.json({ error: 'Fant ikke hendelsen' }, 404);
    const parsed = patchSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const [e] = await db
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.plantId, plant.id), eq(events.userId, userId)));
    if (!e) return c.json({ error: 'Fant ikke hendelsen' }, 404);
    if (e.kind !== 'milepæl') return c.json({ error: 'Stell kan ikke endres her, bare slettes' }, 400);

    const p = parsed.data;
    // Malen avgjør justeringene, så bare egne typer kan få nytt navn
    if (p.type !== undefined && p.type !== e.type && (isTemplate(e.type) || isTemplate(p.type))) {
      return c.json({ error: 'Bare egne hendelsestyper kan få nytt navn' }, 400);
    }
    const precision = p.datePrecision ?? e.datePrecision;
    const occurredOn = normDate(p.occurredOn ?? e.occurredOn, precision);
    const today = await userToday(userId);
    if (occurredOn > today) return c.json({ error: 'Datoen kan ikke være frem i tid' }, 400);

    await db.transaction(async (tx) => {
      await tx
        .update(events)
        .set({
          type: p.type ?? e.type,
          occurredOn,
          datePrecision: precision,
          ...(p.note !== undefined && { note: p.note?.trim() || null }),
          ...(p.actions !== undefined && { actions: p.actions?.length ? p.actions : null }),
        })
        .where(eq(events.id, e.id));
      // Ny dato flytter justeringene
      if (occurredOn !== e.occurredOn) {
        await tx.delete(tempAdjustments).where(and(eq(tempAdjustments.eventId, e.id), eq(tempAdjustments.userId, userId)));
        await addAdjustments(tx, userId, plant.id, e.id, e.type, occurredOn, today);
      }
    });
    return c.json({ ok: true as const });
  })
  .delete('/:eventId', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id') ?? '');
    const eventId = c.req.param('eventId');
    if (!plant || !UUID_RE.test(eventId)) return c.json({ error: 'Fant ikke hendelsen' }, 404);
    // ?restore=1: sett planten tilbake til før-verdiene der feltene ikke er endret siden
    const restore = c.req.query('restore') === '1';
    const [e] = await db
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.plantId, plant.id), eq(events.userId, userId)));
    if (!e) return c.json({ error: 'Fant ikke hendelsen' }, 404);

    const changes = (e.changes ?? null) as Changes | null;

    const restored = await db.transaction(async (tx) => {
      const from = changes?.schedule?.from as ScheduleState | undefined;
      if (from) {
        // Som /events/undo, men bare hvis ingen nyere stell av typen har flyttet planen videre
        const newer = await tx
          .select({ id: events.id })
          .from(events)
          .where(
            and(
              eq(events.plantId, plant.id),
              eq(events.type, e.type),
              eq(events.kind, e.kind),
              or(gt(events.occurredOn, e.occurredOn), and(eq(events.occurredOn, e.occurredOn), gt(events.createdAt, e.createdAt))),
            ),
          )
          .orderBy(desc(events.occurredOn))
          .limit(1);
        if (!newer.length) {
          const where = from.scheduleId
            ? eq(schedules.id, from.scheduleId)
            : and(
                eq(schedules.plantId, plant.id),
                eq(schedules.taskType, e.type as typeof schedules.$inferSelect.taskType),
                eq(schedules.customLabel, ''),
              );
          await tx
            .update(schedules)
            .set({ dueOn: from.dueOn, snoozedUntil: from.snoozedUntil })
            .where(and(eq(schedules.userId, userId), where));
        }
      }
      const restored: string[] = restore ? await restorePlantChanges(tx, userId, plant.id, changes) : [];
      // «Ny plan» (AI-plan): intervallene og forrige AI-plan
      if (restore) restored.push(...(await restoreAiPlan(tx, userId, plant.id, changes)));
      await tx.delete(tempAdjustments).where(and(eq(tempAdjustments.eventId, e.id), eq(tempAdjustments.userId, userId)));
      // Bildene blir liggende i galleriet
      await tx.update(photos).set({ eventId: null }).where(and(eq(photos.eventId, e.id), eq(photos.userId, userId)));
      await tx.delete(events).where(eq(events.id, e.id));
      return restored;
    });
    return c.json({ ok: true as const, restored });
  });
