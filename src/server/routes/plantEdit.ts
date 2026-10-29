import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { events, photos, plants, pots, schedules, zones } from '../db/schema';
import { userToday } from '../lib/due';
import { deleteVariants, imageSize, writeVariants } from '../lib/images';
import { dateSchema, idSchema, jsonBody, UUID_RE } from '../lib/validate';

// Ny plante, redigering og bilder. Lesing (liste og detalj) ligger i routes/plants.ts.

const MAX_UPLOAD = 20 * 1024 * 1024;
const POT_MATERIALS = ['plast', 'terrakotta', 'keramikk', 'tre', 'stoff', 'metall', 'glass', 'annet'] as const;
const RECURRING = ['vanning', 'gjødsling', 'dusjing'] as const;
const ONE_OFF = ['ompotting', 'hypping'] as const;

const text = (max: number) => z.string().trim().max(max).nullable().transform((s) => s || null);

const plantFields = z.object({
  name: z.string().trim().min(1).max(160),
  commonName: text(160),
  latinName: text(160),
  lifespan: z.enum(['staude', 'ettårig']).nullable(),
  zoneId: idSchema.nullable(),
  potId: idSchema.nullable(),
  inGround: z.boolean(),
  potDiameterCm: z.number().int().min(0).max(1000).nullable(),
  potMaterial: z.enum(POT_MATERIALS).nullable(),
  hasDrainage: z.boolean().nullable(),
  soil: text(40),
  notes: text(10_000),
});

const scheduleInput = z.union([
  z.object({
    taskType: z.enum(RECURRING),
    enabled: z.boolean(),
    intervalDays: z.number().int().min(1).max(365).nullable(),
    // false fjerner sesongvariasjonen fra pleieplanen, så intervallet gjelder hele året
    keepSeasonal: z.boolean().optional(),
  }),
  z.object({ taskType: z.enum(ONE_OFF), enabled: z.boolean(), dueOn: dateSchema.nullable() }),
]);
const schedulesSchema = z
  .array(scheduleInput)
  .max(10)
  .refine((list) => new Set(list.map((s) => s.taskType)).size === list.length, 'Samme oppgavetype flere ganger');

const createSchema = plantFields.extend({ schedules: schedulesSchema.optional() });
const patchSchema = plantFields
  .partial()
  .extend({
    schedules: schedulesSchema.optional(),
    // Et av plantens egne bilder, eller null for ingen forside
    coverPhotoId: idSchema.nullable().optional(),
    // Sone/potte endret: lagre som milepæl (Flyttet/Ompottet). false = bare en rettelse.
    logMove: z.boolean().optional(),
  });

type PlantRow = typeof plants.$inferSelect;
type Place = Pick<PlantRow, 'zoneId' | 'potId' | 'inGround' | 'potDiameterCm' | 'potMaterial' | 'hasDrainage'>;

/** I bakken: ingen potte. Delt potte: ingen egne pottefelt. */
function normalizePlace<T extends Place>(p: T): T {
  if (p.inGround) return { ...p, potId: null, potDiameterCm: null, potMaterial: null, hasDrainage: null };
  if (p.potId) return { ...p, potDiameterCm: null, potMaterial: null, hasDrainage: null };
  return p;
}

/** Sjekker at sone og potte (hvis satt) tilhører brukeren; gir feilmelding eller null */
async function checkRefs(userId: string, zoneId: string | null | undefined, potId: string | null | undefined) {
  if (zoneId) {
    const [z] = await db.select({ id: zones.id }).from(zones).where(and(eq(zones.id, zoneId), eq(zones.userId, userId)));
    if (!z) return 'Fant ikke sonen';
  }
  if (potId) {
    const [p] = await db.select({ id: pots.id }).from(pots).where(and(eq(pots.id, potId), eq(pots.userId, userId)));
    if (!p) return 'Fant ikke potta';
  }
  return null;
}

const ownPlant = async (userId: string, id: string) =>
  UUID_RE.test(id) ? (await db.select().from(plants).where(and(eq(plants.id, id), eq(plants.userId, userId))))[0] : undefined;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ScheduleInput = z.infer<typeof scheduleInput>;

/** Oppretter eller oppdaterer planens rader (customLabel ''). Avslåtte typer uten rad opprettes ikke. */
async function saveSchedules(tx: Tx, userId: string, plantId: string, list: ScheduleInput[]) {
  const existing = await tx
    .select()
    .from(schedules)
    .where(and(eq(schedules.userId, userId), eq(schedules.plantId, plantId), eq(schedules.customLabel, '')));
  for (const s of list) {
    const row = existing.find((e) => e.taskType === s.taskType);
    const values =
      'intervalDays' in s
        ? { enabled: s.enabled, intervalDays: s.intervalDays, ...(s.keepSeasonal === false ? { seasonalIntervals: null } : {}) }
        : { enabled: s.enabled, dueOn: s.dueOn };
    if (row) {
      await tx.update(schedules).set(values).where(and(eq(schedules.id, row.id), eq(schedules.userId, userId)));
    } else if (s.enabled && ('intervalDays' in s ? s.intervalDays : s.dueOn)) {
      await tx.insert(schedules).values({ id: randomUUID(), userId, plantId, taskType: s.taskType, customLabel: '', ...values });
    }
  }
}

const scheduleError = (list: ScheduleInput[] | undefined) =>
  list?.some((s) => s.enabled && 'intervalDays' in s && !s.intervalDays) ? 'Intervall mangler for en påslått oppgave' : null;

export const plantEditRoutes = new Hono<AuthEnv>()
  // Alt skjemaet trenger: feltene, pleieplanen og bildene
  .get('/:id/edit', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id'));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const [sched, gallery] = await Promise.all([
      db
        .select({
          taskType: schedules.taskType,
          intervalDays: schedules.intervalDays,
          seasonalIntervals: schedules.seasonalIntervals,
          dueOn: schedules.dueOn,
          enabled: schedules.enabled,
        })
        .from(schedules)
        .where(and(eq(schedules.userId, userId), eq(schedules.plantId, plant.id), eq(schedules.customLabel, ''))),
      db
        .select({ id: photos.id, takenOn: photos.takenOn })
        .from(photos)
        .where(and(eq(photos.userId, userId), eq(photos.plantId, plant.id)))
        .orderBy(desc(photos.takenOn), desc(photos.createdAt)),
    ]);
    const { legacyJson: _l, aiPlan: _a, userId: _u, ...rest } = plant;
    return c.json({ plant: rest, schedules: sched, photos: gallery });
  })
  .post('/', async (c) => {
    const parsed = createSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const { schedules: list, ...fields } = parsed.data;
    const err = scheduleError(list) ?? (await checkRefs(userId, fields.zoneId, fields.potId));
    if (err) return c.json({ error: err }, 400);
    const id = randomUUID();
    await db.transaction(async (tx) => {
      await tx.insert(plants).values({ ...normalizePlace(fields), id, userId });
      if (list) await saveSchedules(tx, userId, id, list);
    });
    return c.json({ id }, 201);
  })
  .patch('/:id', async (c) => {
    const parsed = patchSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id'));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const { schedules: list, logMove = true, coverPhotoId, ...patch } = parsed.data;
    const err = scheduleError(list) ?? (await checkRefs(userId, patch.zoneId, patch.potId));
    if (err) return c.json({ error: err }, 400);
    if (coverPhotoId) {
      const [ph] = await db
        .select({ id: photos.id })
        .from(photos)
        .where(and(eq(photos.id, coverPhotoId), eq(photos.userId, userId), eq(photos.plantId, plant.id)));
      if (!ph) return c.json({ error: 'Fant ikke bildet' }, 400);
    }

    const next = normalizePlace({ ...plant, ...patch });
    const moveKeys = ['zoneId', 'potId', 'inGround', 'potDiameterCm', 'potMaterial'] as const;
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const k of moveKeys) if (next[k] !== plant[k]) changes[k] = { from: plant[k], to: next[k] };
    const moved = 'zoneId' in changes;
    const repotted = Object.keys(changes).some((k) => k !== 'zoneId');

    const set: Partial<PlantRow> = Object.fromEntries(Object.keys(plantFields.shape).map((k) => [k, next[k as keyof typeof next]]));
    if (coverPhotoId !== undefined) set.coverPhotoId = coverPhotoId;
    let eventId: string | null = null;
    const today = await userToday(userId);
    await db.transaction(async (tx) => {
      await tx.update(plants).set(set).where(and(eq(plants.id, plant.id), eq(plants.userId, userId)));
      if (list) await saveSchedules(tx, userId, plant.id, list);
      if (logMove && (moved || repotted)) {
        eventId = randomUUID();
        await tx.insert(events).values({
          id: eventId,
          userId,
          plantId: plant.id,
          kind: 'milepæl',
          type: repotted ? 'ompottet' : 'flyttet',
          actions: moved && repotted ? ['ompottet', 'flyttet'] : null,
          occurredOn: today,
          changes,
          source: 'app',
        });
      }
    });
    return c.json({ ok: true as const, eventId });
  })
  // Multipart med feltet «file». Blir forsidebilde hvis planten ikke har et, eller med cover=1.
  .post(
    '/:id/photos',
    bodyLimit({ maxSize: MAX_UPLOAD, onError: (c) => c.json({ error: 'Bildet er for stort (maks 20 MB)' }, 413) }),
    async (c) => {
      const userId = c.get('user').id;
      const plant = await ownPlant(userId, c.req.param('id'));
      if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
      const body = await c.req.parseBody().catch(() => null);
      const file = body?.file;
      if (!(file instanceof File) || file.size === 0) return c.json({ error: 'Mangler bilde' }, 400);
      const input = Buffer.from(await file.arrayBuffer());
      const size = await imageSize(input).catch(() => null);
      if (!size?.width || !size.height) return c.json({ error: 'Bildeformatet støttes ikke' }, 400);

      const id = randomUUID();
      await writeVariants(input, id);
      try {
        const makeCover = body?.cover === '1' || !plant.coverPhotoId;
        await db.transaction(async (tx) => {
          await tx.insert(photos).values({ id, userId, plantId: plant.id, takenOn: await userToday(userId), fileBase: id, ...size });
          if (makeCover) await tx.update(plants).set({ coverPhotoId: id }).where(and(eq(plants.id, plant.id), eq(plants.userId, userId)));
        });
        return c.json({ id, cover: makeCover, ...size }, 201);
      } catch (e) {
        await deleteVariants(id);
        throw e;
      }
    },
  )
  // Sletter raden og filene. Var det forsidebildet, blir det nyeste gjenværende bildet forside.
  .delete('/:id/photos/:photoId', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id'));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const [photo] = await db
      .select()
      .from(photos)
      .where(and(eq(photos.id, c.req.param('photoId')), eq(photos.userId, userId), eq(photos.plantId, plant.id)));
    if (!photo) return c.json({ error: 'Fant ikke bildet' }, 404);
    let coverPhotoId = plant.coverPhotoId;
    await db.transaction(async (tx) => {
      await tx.delete(photos).where(and(eq(photos.id, photo.id), eq(photos.userId, userId)));
      if (plant.coverPhotoId === photo.id) {
        const [newest] = await tx
          .select({ id: photos.id })
          .from(photos)
          .where(and(eq(photos.userId, userId), eq(photos.plantId, plant.id)))
          .orderBy(desc(photos.takenOn), desc(photos.createdAt))
          .limit(1);
        coverPhotoId = newest?.id ?? null;
        await tx.update(plants).set({ coverPhotoId }).where(and(eq(plants.id, plant.id), eq(plants.userId, userId)));
      }
    });
    await deleteVariants(photo.fileBase);
    return c.json({ ok: true as const, coverPhotoId });
  });
