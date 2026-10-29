import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, isNotNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { events, fertilizers, userSettings } from '../db/schema';
import { jsonBody } from '../lib/validate';

const text = (max: number) => z.string().trim().max(max).nullable().transform((s) => s || null);

const fertilizerSchema = z.object({
  name: z.string().trim().min(1).max(160),
  type: z.enum(['granulat', 'flytende', 'annet']),
  composition: z.enum(['organisk', 'mineralsk', 'hjemmelaget']).nullable(),
  npk: text(40),
  role: z.enum(['hovednæring', 'biostimulant', 'jordforbedrer', 'supplement', 'kalsiumkilde']).nullable(),
  releaseSpeed: z.enum(['rask', 'langsom', 'svært langsom']).nullable(),
  minIntervalDays: z.number().int().min(0).max(3650).nullable(),
  frequency: text(5000),
  dose: text(5000),
  usage: text(5000),
  bestFor: text(5000),
  avoidFor: text(5000),
  warnings: text(5000),
  quantityNote: text(5000),
  active: z.boolean(),
});

const own = async (userId: string, id: string) =>
  (await db.select({ id: fertilizers.id }).from(fertilizers).where(and(eq(fertilizers.id, id), eq(fertilizers.userId, userId))))[0];

export const fertilizerRoutes = new Hono<AuthEnv>()
  // Standard: aktive, kort form (I dag-siden). ?all=1: alle felt, også inaktive, med antall bruk i loggen.
  .get('/', async (c) => {
    const userId = c.get('user').id;
    if (c.req.query('all') !== '1') {
      const rows = await db
        .select({ id: fertilizers.id, name: fertilizers.name, type: fertilizers.type })
        .from(fertilizers)
        .where(and(eq(fertilizers.userId, userId), eq(fertilizers.active, true)))
        .orderBy(asc(fertilizers.name));
      return c.json(rows);
    }
    const [rows, used] = await Promise.all([
      db.select().from(fertilizers).where(eq(fertilizers.userId, userId)).orderBy(asc(fertilizers.name)),
      db
        .select({ fertilizerId: events.fertilizerId, n: count() })
        .from(events)
        .where(and(eq(events.userId, userId), isNotNull(events.fertilizerId)))
        .groupBy(events.fertilizerId),
    ]);
    const byId = new Map(used.map((u) => [u.fertilizerId, u.n]));
    return c.json(rows.map(({ userId: _u, ...f }) => ({ ...f, usedCount: byId.get(f.id) ?? 0 })));
  })
  .post('/', async (c) => {
    const parsed = fertilizerSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const id = randomUUID();
    await db.insert(fertilizers).values({ ...parsed.data, id, userId: c.get('user').id });
    return c.json({ id }, 201);
  })
  .patch('/:id', async (c) => {
    const parsed = fertilizerSchema.partial().safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const id = c.req.param('id');
    if (!(await own(userId, id))) return c.json({ error: 'Fant ikke gjødselen' }, 404);
    if (Object.keys(parsed.data).length) {
      await db.update(fertilizers).set(parsed.data).where(and(eq(fertilizers.id, id), eq(fertilizers.userId, userId)));
    }
    return c.json({ ok: true as const });
  })
  // Gjødsel som er brukt i loggen slettes ikke (loggen skal fortsatt vise navnet); sett den inaktiv i stedet
  .delete('/:id', async (c) => {
    const userId = c.get('user').id;
    const id = c.req.param('id');
    if (!(await own(userId, id))) return c.json({ error: 'Fant ikke gjødselen' }, 404);
    const [used] = await db
      .select({ n: count() })
      .from(events)
      .where(and(eq(events.userId, userId), eq(events.fertilizerId, id)));
    if (used.n) return c.json({ error: 'Gjødselen er brukt i loggen', usedCount: used.n }, 409);
    await db.transaction(async (tx) => {
      await tx
        .update(userSettings)
        .set({ defaultFertilizerId: null })
        .where(and(eq(userSettings.userId, userId), eq(userSettings.defaultFertilizerId, id)));
      await tx.delete(fertilizers).where(and(eq(fertilizers.id, id), eq(fertilizers.userId, userId)));
    });
    return c.json({ ok: true as const });
  });
