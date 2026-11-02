import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { LIGHT_LEVELS, lightReadings, zones } from '../db/schema';
import { conditionsNow } from '../lib/weather';
import { jsonBody, UUID_RE } from '../lib/validate';

// Lysmålinger per sone (logg). Monteres på /zones ved siden av zoneRoutes.

const bodySchema = z.object({
  lux: z.number().int().min(0).max(200_000),
  lightLevel: z.enum(LIGHT_LEVELS),
  method: z.enum(['exposure', 'luma']),
  // Valgfritt: tidspunktet målingen ble gjort (for målinger som lagres etter at sonen er opprettet)
  measuredAt: z.string().datetime().optional(),
});

const ownZone = async (userId: string, id: string) =>
  UUID_RE.test(id) && (await db.select({ id: zones.id }).from(zones).where(and(eq(zones.id, id), eq(zones.userId, userId))))[0];

export const lightReadingRoutes = new Hono<AuthEnv>()
  .get('/:id/light-readings', async (c) => {
    const userId = c.get('user').id;
    const zoneId = c.req.param('id');
    if (!(await ownZone(userId, zoneId))) return c.json({ error: 'Fant ikke sonen' }, 404);
    const rows = await db
      .select()
      .from(lightReadings)
      .where(and(eq(lightReadings.zoneId, zoneId), eq(lightReadings.userId, userId)))
      .orderBy(desc(lightReadings.measuredAt))
      .limit(100);
    return c.json({ readings: rows });
  })
  .post('/:id/light-readings', async (c) => {
    const userId = c.get('user').id;
    const zoneId = c.req.param('id');
    const parsed = bodySchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    if (!(await ownZone(userId, zoneId))) return c.json({ error: 'Fant ikke sonen' }, 404);

    const now = Date.now();
    const at = parsed.data.measuredAt ? Date.parse(parsed.data.measuredAt) : now;
    if (at > now + 60_000 || at < now - 86_400_000) return c.json({ error: 'Tidspunktet må være siste døgn' }, 400);

    const weather = await conditionsNow(userId); // null uten posisjon eller når met.no ikke svarer
    const row = {
      id: randomUUID(),
      userId,
      zoneId,
      measuredAt: new Date(at),
      lux: parsed.data.lux,
      lightLevel: parsed.data.lightLevel,
      method: parsed.data.method,
      cloudCover: weather?.cloudCover ?? null,
      weatherSymbol: weather?.symbol ?? null,
    };
    await db.insert(lightReadings).values(row);
    return c.json(row, 201);
  })
  .delete('/:id/light-readings/:readingId', async (c) => {
    const userId = c.get('user').id;
    const readingId = c.req.param('readingId');
    if (!UUID_RE.test(readingId)) return c.json({ error: 'Fant ikke målingen' }, 404);
    await db.delete(lightReadings).where(and(eq(lightReadings.id, readingId), eq(lightReadings.zoneId, c.req.param('id')), eq(lightReadings.userId, userId)));
    return c.json({ ok: true });
  });
