import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { fertilizers, userSettings } from '../db/schema';
import { dateSchema, idSchema, jsonBody } from '../lib/validate';

const patchSchema = z
  .object({
    handedness: z.enum(['left', 'right']),
    city: z.string().max(120).nullable(),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    notifyTime: z.string().regex(/^\d{2}:\d{2}$/),
    defaultSnoozeDays: z.number().int().min(1).max(30),
    defaultFertilizerId: idSchema.nullable(),
    awayFrom: dateSchema.nullable(),
    awayUntil: dateSchema.nullable(),
  })
  .partial()
  .refine((v) => !v.awayFrom || !v.awayUntil || v.awayFrom <= v.awayUntil, { message: 'Fra-datoen må komme før til-datoen' });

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
    const parsed = patchSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const fertId = parsed.data.defaultFertilizerId;
    if (fertId) {
      const [found] = await db
        .select({ id: fertilizers.id })
        .from(fertilizers)
        .where(and(eq(fertilizers.id, fertId), eq(fertilizers.userId, userId)));
      if (!found) return c.json({ error: 'Ukjent gjødsel' }, 400);
    }
    const { latitude, longitude, ...rest } = parsed.data;
    const coords = {
      ...(latitude !== undefined && { latitude: latitude === null ? null : latitude.toFixed(5) }),
      ...(longitude !== undefined && { longitude: longitude === null ? null : longitude.toFixed(5) }),
    };
    await db.update(userSettings).set({ ...rest, ...coords }).where(eq(userSettings.userId, userId));
    const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
    return c.json(row);
  });
