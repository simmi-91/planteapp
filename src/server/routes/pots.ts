import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { plants, pots, zones } from '../db/schema';
import { idSchema, jsonBody } from '../lib/validate';

const potSchema = z.object({
  name: z.string().trim().min(1).max(120),
  zoneId: idSchema.nullable(),
  // Desimalkolonne: skrives som streng
  sizeLiters: z.number().min(0).max(99_999).nullable().transform((n) => (n == null ? null : n.toFixed(1))),
  diameterCm: z.number().int().min(0).max(1000).nullable(),
  material: z.enum(['plast', 'terrakotta', 'keramikk', 'tre', 'stoff', 'metall', 'glass', 'annet']).nullable(),
  hasDrainage: z.boolean().nullable(),
  onVacation: z.boolean(),
});

const ownPot = async (userId: string, id: string) =>
  (await db.select({ id: pots.id }).from(pots).where(and(eq(pots.id, id), eq(pots.userId, userId))))[0];

async function zoneIsOwn(userId: string, zoneId: string | null | undefined) {
  if (!zoneId) return true;
  return !!(await db.select({ id: zones.id }).from(zones).where(and(eq(zones.id, zoneId), eq(zones.userId, userId))))[0];
}

export const potRoutes = new Hono<AuthEnv>()
  // Potter med antall planter (ikke arkiverte) i hver
  .get('/', async (c) => {
    const userId = c.get('user').id;
    const [rows, counts] = await Promise.all([
      db.select().from(pots).where(eq(pots.userId, userId)).orderBy(asc(pots.name)),
      db
        .select({ potId: plants.potId, n: count() })
        .from(plants)
        .where(and(eq(plants.userId, userId), isNull(plants.archivedAt)))
        .groupBy(plants.potId),
    ]);
    const byPot = new Map(counts.map((r) => [r.potId, r.n]));
    return c.json(rows.map(({ userId: _u, ...p }) => ({ ...p, plantCount: byPot.get(p.id) ?? 0 })));
  })
  .post('/', async (c) => {
    const parsed = potSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    if (!(await zoneIsOwn(userId, parsed.data.zoneId))) return c.json({ error: 'Fant ikke sonen' }, 400);
    const id = randomUUID();
    await db.insert(pots).values({ ...parsed.data, id, userId });
    return c.json({ id }, 201);
  })
  .patch('/:id', async (c) => {
    const parsed = potSchema.partial().safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const id = c.req.param('id');
    if (!(await ownPot(userId, id))) return c.json({ error: 'Fant ikke potta' }, 404);
    if (!(await zoneIsOwn(userId, parsed.data.zoneId))) return c.json({ error: 'Fant ikke sonen' }, 400);
    if (Object.keys(parsed.data).length) {
      await db.update(pots).set(parsed.data).where(and(eq(pots.id, id), eq(pots.userId, userId)));
    }
    return c.json({ ok: true as const });
  })
  // Planter i potta mister potta (set null), så det må bekreftes med ?force=1
  .delete('/:id', async (c) => {
    const userId = c.get('user').id;
    const id = c.req.param('id');
    if (!(await ownPot(userId, id))) return c.json({ error: 'Fant ikke potta' }, 404);
    const [used] = await db
      .select({ n: count() })
      .from(plants)
      .where(and(eq(plants.userId, userId), eq(plants.potId, id)));
    if (used.n && c.req.query('force') !== '1') return c.json({ error: 'Potta er i bruk', plants: used.n }, 409);
    await db.delete(pots).where(and(eq(pots.id, id), eq(pots.userId, userId)));
    return c.json({ ok: true as const });
  });
