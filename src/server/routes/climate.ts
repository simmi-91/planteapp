import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { locations, netatmoAccounts } from '../db/schema';
import { climateDays, syncUser } from '../lib/climate';
import { NetatmoError } from '../lib/netatmo';
import { UUID_RE } from '../lib/validate';

// Klimadata fra Netatmo. Monteres på /netatmo og /locations ved siden av de andre rutene.

export const netatmoSyncRoutes = new Hono<AuthEnv>().post('/sync', async (c) => {
  const userId = c.get('user').id;
  const [account] = await db.select({ userId: netatmoAccounts.userId }).from(netatmoAccounts).where(eq(netatmoAccounts.userId, userId));
  if (!account) return c.json({ error: 'Netatmo er ikke tilkoblet' }, 409);
  try {
    return c.json(await syncUser(userId));
  } catch (err) {
    if (err instanceof NetatmoError) return c.json({ error: err.message }, err.status as 400 | 401 | 409 | 501 | 502);
    console.error('netatmo-synk feilet:', err);
    return c.json({ error: 'Kunne ikke hente klimadata' }, 502);
  }
});

export const locationClimateRoutes = new Hono<AuthEnv>().get('/:id/climate', async (c) => {
  const userId = c.get('user').id;
  const id = c.req.param('id');
  const days = Math.min(Math.max(Math.floor(Number(c.req.query('days') ?? 30)) || 30, 1), 400);
  const own = UUID_RE.test(id) && (await db.select({ id: locations.id }).from(locations).where(and(eq(locations.id, id), eq(locations.userId, userId))))[0];
  if (!own) return c.json({ error: 'Fant ikke stedet' }, 404);
  return c.json({ days: await climateDays(id, days) });
});
