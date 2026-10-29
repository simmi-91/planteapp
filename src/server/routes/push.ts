import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { pushSubscriptions } from '../db/schema';
import { env } from '../env';
import { completeSchedules, ownSchedules, snoozeSchedules } from '../lib/care';
import { dueTasks, userToday } from '../lib/due';
import { dailySummary } from '../lib/notify';
import { endpointHash, pushEnabled, sendToUser } from '../lib/push';
import { jsonBody } from '../lib/validate';

const subscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({ p256dh: z.string().min(1).max(255), auth: z.string().min(1).max(255) }),
});
const unsubscribeSchema = z.object({ endpoint: z.string().url().max(2048) });
const actionSchema = z.object({ action: z.enum(['vannet', 'utsett']) });

const notConfigured = { error: 'Push er ikke satt opp på serveren (VAPID-nøkler mangler)' };

export const pushRoutes = new Hono<AuthEnv>()
  .get('/key', (c) => c.json({ publicKey: pushEnabled ? env.VAPID_PUBLIC_KEY : null }))
  .post('/subscribe', async (c) => {
    const parsed = subscribeSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const { endpoint, keys } = parsed.data;
    const userId = c.get('user').id;
    // Samme nettleser kan ha byttet bruker: abonnementet følger den som abonnerte sist
    await db
      .insert(pushSubscriptions)
      .values({ id: randomUUID(), userId, endpointHash: endpointHash(endpoint), endpoint, p256dh: keys.p256dh, auth: keys.auth })
      .onDuplicateKeyUpdate({ set: { userId, endpoint, p256dh: keys.p256dh, auth: keys.auth } });
    return c.json({ ok: true as const });
  })
  .post('/unsubscribe', async (c) => {
    const parsed = unsubscribeSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    await db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpointHash, endpointHash(parsed.data.endpoint))));
    return c.json({ ok: true as const });
  })
  .post('/test', async (c) => {
    if (!pushEnabled) return c.json(notConfigured, 503);
    const userId = c.get('user').id;
    const today = await userToday(userId);
    // Dagens ekte oppsummering, så knappene kan prøves. Merker ikke dagens varsel som sendt.
    const payload = dailySummary(await dueTasks(userId, today, today)) ?? {
      title: 'Testvarsel',
      body: 'Varsler virker. Ingenting å gjøre i dag.',
      tag: 'test',
      url: '/',
    };
    const result = await sendToUser(userId, payload);
    if (!result.sent && !result.failed) return c.json({ error: 'Ingen abonnementer. Slå på varsler først.', ...result }, 400);
    return c.json(result);
  })
  // Handlingsknappene i varselet (fra service workeren, med sesjonscookien)
  .post('/action', async (c) => {
    const parsed = actionSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const userId = c.get('user').id;
    const today = await userToday(userId);
    const due = await dueTasks(userId, today, today);
    const tasks = parsed.data.action === 'vannet' ? due.filter((t) => t.taskType === 'vanning') : due;
    if (!tasks.length) return c.json({ count: 0 });
    const own = await ownSchedules(userId, tasks.map((t) => t.scheduleId));
    if (!own) return c.json({ error: 'Fant ikke oppgaven' }, 404);
    if (parsed.data.action === 'vannet') {
      await completeSchedules(userId, own, tasks.map((t) => ({ scheduleId: t.scheduleId })), 'utført', 'push');
      return c.json({ count: tasks.length });
    }
    const { until } = await snoozeSchedules(userId, own);
    return c.json({ count: tasks.length, until });
  });
