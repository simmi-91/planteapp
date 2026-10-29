import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { userSettings } from '../db/schema';

const patchSchema = z
  .object({
    handedness: z.enum(['left', 'right']),
    city: z.string().max(120).nullable(),
    notifyTime: z.string().regex(/^\d{2}:\d{2}$/),
    defaultSnoozeDays: z.number().int().min(1).max(30),
  })
  .partial();

export const settingsRoutes = new Hono<AuthEnv>()
  .get('/', async (c) => {
    const userId = c.get('user').id;
    let [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
    if (!row) {
      await db.insert(userSettings).values({ userId });
      [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
    }
    return c.json(row);
  })
  .patch('/', async (c) => {
    const parsed = patchSchema.safeParse(await c.req.json());
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    await db.update(userSettings).set(parsed.data).where(eq(userSettings.userId, userId));
    const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
    return c.json(row);
  });
