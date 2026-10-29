import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { fertilizers } from '../db/schema';

export const fertilizerRoutes = new Hono<AuthEnv>().get('/', async (c) => {
  const rows = await db
    .select({ id: fertilizers.id, name: fertilizers.name, type: fertilizers.type })
    .from(fertilizers)
    .where(and(eq(fertilizers.userId, c.get('user').id), eq(fertilizers.active, true)))
    .orderBy(asc(fertilizers.name));
  return c.json(rows);
});
