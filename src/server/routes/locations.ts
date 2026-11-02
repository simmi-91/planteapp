import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { LIGHT_LEVELS, locations, plants, pots, zones } from '../db/schema';
import { idSchema, jsonBody } from '../lib/validate';

const text = (max: number) => z.string().trim().max(max).nullable().transform((s) => s || null);
// Desimalkolonner leses og skrives som streng i mysql2
const temp = z.number().min(-60).max(60).nullable().transform((n) => (n == null ? null : n.toFixed(1)));
const mac = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/, 'Må være en MAC-adresse (xx:xx:xx:xx:xx:xx)')
  .nullable()
  .optional();
const nonNeg = (max: number) => z.number().int().min(0).max(max).nullable();

const locationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: text(5000),
  isOutdoor: z.boolean(),
  tempSummerAvg: temp,
  tempWinterAvg: temp,
  // Netatmo: modulen som måler stedet og hovedstasjonen den hører til (MAC-adresser, små bokstaver)
  netatmoModuleId: mac,
  netatmoDeviceId: mac,
});

const zoneSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: text(5000),
  lightLevel: z.enum(LIGHT_LEVELS).nullable(),
  windowDirection: z.enum(['N', 'NØ', 'Ø', 'SØ', 'S', 'SV', 'V', 'NV']).nullable(),
  distanceToWindowCm: nonNeg(10_000),
  luxSummer: nonNeg(200_000),
  luxWinter: nonNeg(200_000),
  humidity: z.enum(['lav', 'normal', 'høy']).nullable(),
  isRainExposed: z.boolean(),
  hasGrowLight: z.boolean(),
  growLightHours: z.number().int().min(0).max(24).nullable(),
  hasHeatMat: z.boolean(),
  nearHeatSource: z.boolean(),
});

const reorderSchema = z.object({ ids: z.array(idSchema).min(1).max(500) });

/** Antall planter (ikke arkiverte) per sone */
async function plantCountsByZone(userId: string) {
  const rows = await db
    .select({ zoneId: plants.zoneId, n: count() })
    .from(plants)
    .where(and(eq(plants.userId, userId), isNull(plants.archivedAt)))
    .groupBy(plants.zoneId);
  return new Map(rows.map((r) => [r.zoneId, r.n]));
}

/** Hva som mister sonen hvis sonene slettes: planter (også arkiverte) og potter */
async function usage(userId: string, zoneIds: string[]) {
  if (!zoneIds.length) return { plants: 0, pots: 0 };
  const [[p], [q]] = await Promise.all([
    db.select({ n: count() }).from(plants).where(and(eq(plants.userId, userId), inArray(plants.zoneId, zoneIds))),
    db.select({ n: count() }).from(pots).where(and(eq(pots.userId, userId), inArray(pots.zoneId, zoneIds))),
  ]);
  return { plants: p.n, pots: q.n };
}

const ownLocation = async (userId: string, id: string) =>
  (await db.select().from(locations).where(and(eq(locations.id, id), eq(locations.userId, userId))))[0];
const ownZone = async (userId: string, id: string) =>
  (await db.select().from(zones).where(and(eq(zones.id, id), eq(zones.userId, userId))))[0];

/** Setter sortOrder etter rekkefølgen i ids; alle må tilhøre brukeren */
async function reorder(table: typeof locations | typeof zones, userId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) return false;
  const found = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.userId, userId), inArray(table.id, ids)));
  if (found.length !== ids.length) return false;
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) {
      await tx
        .update(table)
        .set({ sortOrder: i })
        .where(and(eq(table.id, id), eq(table.userId, userId)));
    }
  });
  return true;
}

export const locationRoutes = new Hono<AuthEnv>()
  // Steder med soner, sortert, med antall planter per sone
  .get('/', async (c) => {
    const userId = c.get('user').id;
    const [locs, zs, counts] = await Promise.all([
      db.select().from(locations).where(eq(locations.userId, userId)).orderBy(asc(locations.sortOrder), asc(locations.name)),
      db.select().from(zones).where(eq(zones.userId, userId)).orderBy(asc(zones.sortOrder), asc(zones.name)),
      plantCountsByZone(userId),
    ]);
    return c.json(
      locs.map(({ userId: _u, createdAt: _c, ...l }) => ({
        ...l,
        zones: zs
          .filter((z) => z.locationId === l.id)
          .map(({ userId: _u2, ...z }) => ({ ...z, plantCount: counts.get(z.id) ?? 0 })),
      })),
    );
  })
  .post('/', async (c) => {
    const parsed = locationSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const [last] = await db
      .select({ n: count() })
      .from(locations)
      .where(eq(locations.userId, userId));
    const id = randomUUID();
    await db.insert(locations).values({ ...parsed.data, id, userId, sortOrder: last.n });
    return c.json({ id }, 201);
  })
  .post('/reorder', async (c) => {
    const parsed = reorderSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    if (!(await reorder(locations, c.get('user').id, parsed.data.ids))) return c.json({ error: 'Fant ikke stedet' }, 404);
    return c.json({ ok: true as const });
  })
  .patch('/:id', async (c) => {
    const parsed = locationSchema.partial().safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const id = c.req.param('id');
    if (!(await ownLocation(userId, id))) return c.json({ error: 'Fant ikke stedet' }, 404);
    if (Object.keys(parsed.data).length) {
      await db.update(locations).set(parsed.data).where(and(eq(locations.id, id), eq(locations.userId, userId)));
    }
    return c.json({ ok: true as const });
  })
  // Sonene slettes med stedet. Planter og potter i dem mister sonen, så det må bekreftes med ?force=1.
  .delete('/:id', async (c) => {
    const userId = c.get('user').id;
    const id = c.req.param('id');
    if (!(await ownLocation(userId, id))) return c.json({ error: 'Fant ikke stedet' }, 404);
    const zoneIds = (await db.select({ id: zones.id }).from(zones).where(and(eq(zones.userId, userId), eq(zones.locationId, id)))).map((z) => z.id);
    const used = await usage(userId, zoneIds);
    if ((used.plants || used.pots) && c.req.query('force') !== '1') {
      return c.json({ error: 'Stedet er i bruk', zones: zoneIds.length, ...used }, 409);
    }
    await db.delete(locations).where(and(eq(locations.id, id), eq(locations.userId, userId)));
    return c.json({ ok: true as const });
  })
  .post('/:id/zones', async (c) => {
    const parsed = zoneSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const locationId = c.req.param('id');
    if (!(await ownLocation(userId, locationId))) return c.json({ error: 'Fant ikke stedet' }, 404);
    const [last] = await db
      .select({ n: count() })
      .from(zones)
      .where(and(eq(zones.userId, userId), eq(zones.locationId, locationId)));
    const id = randomUUID();
    await db.insert(zones).values({ ...parsed.data, id, userId, locationId, sortOrder: last.n });
    return c.json({ id }, 201);
  });

export const zoneRoutes = new Hono<AuthEnv>()
  // Rekkefølge innen ett sted
  .post('/reorder', async (c) => {
    const parsed = reorderSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    if (!(await reorder(zones, c.get('user').id, parsed.data.ids))) return c.json({ error: 'Fant ikke sonen' }, 404);
    return c.json({ ok: true as const });
  })
  .patch('/:id', async (c) => {
    const parsed = zoneSchema.extend({ locationId: idSchema }).partial().safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const id = c.req.param('id');
    if (!(await ownZone(userId, id))) return c.json({ error: 'Fant ikke sonen' }, 404);
    if (parsed.data.locationId && !(await ownLocation(userId, parsed.data.locationId))) {
      return c.json({ error: 'Fant ikke stedet' }, 400);
    }
    if (Object.keys(parsed.data).length) {
      await db.update(zones).set(parsed.data).where(and(eq(zones.id, id), eq(zones.userId, userId)));
    }
    return c.json({ ok: true as const });
  })
  .delete('/:id', async (c) => {
    const userId = c.get('user').id;
    const id = c.req.param('id');
    if (!(await ownZone(userId, id))) return c.json({ error: 'Fant ikke sonen' }, 404);
    const used = await usage(userId, [id]);
    if ((used.plants || used.pots) && c.req.query('force') !== '1') {
      return c.json({ error: 'Sonen er i bruk', ...used }, 409);
    }
    await db.delete(zones).where(and(eq(zones.id, id), eq(zones.userId, userId)));
    return c.json({ ok: true as const });
  });
