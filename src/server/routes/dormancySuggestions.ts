import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { plants, suggestionDismissals } from '../db/schema';
import { DORMANCY_KINDS } from '../lib/dormancyCore';
import { addDays, userToday } from '../lib/due';
import { idSchema, jsonBody } from '../lib/validate';

const dismissSchema = z.object({
  plantId: idSchema,
  kind: z.enum(DORMANCY_KINDS),
  days: z.number().int().min(1).max(60).default(7),
});

export const dormancySuggestionRoutes = new Hono<AuthEnv>()
  // «Ikke ennå»: skjuler forslaget i `days` dager (standard 7)
  .post('/dismiss', async (c) => {
    const parsed = dismissSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const { plantId, kind, days } = parsed.data;
    const [plant] = await db.select({ id: plants.id }).from(plants).where(and(eq(plants.id, plantId), eq(plants.userId, userId)));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const until = addDays(await userToday(userId), days);
    await db.insert(suggestionDismissals).values({ id: randomUUID(), userId, plantId, kind, until }).onDuplicateKeyUpdate({ set: { until } });
    return c.json({ until });
  });
