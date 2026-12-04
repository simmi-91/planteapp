import { createHash } from 'node:crypto';
import { and, eq, isNull, ne, or } from 'drizzle-orm';
import webpush from 'web-push';
import { db } from '../db/client';
import { pushSubscriptions, userSettings } from '../db/schema';
import { env } from '../env';
import { heatPlaces } from './climateSummary';
import { dormancySuggestions } from './dormancy';
import { dormancyLines } from './dormancyCore';
import { awayNow, dueTasks } from './due';
import { heatLine } from './heatCore';
import { frostFor, measuredFrost } from './frost';
import { measuredFrostLine } from './measuredCore';
import { dailySummary, shouldNotify, type PushPayload } from './notify';
import { frostLine } from './weather';

// Web Push: én samlet push per bruker per dag på notifyTime, med knappene «Vannet ✓» og «Utsett».
// Knappene håndteres i public/sw.js, som kaller POST /api/push/action med sesjonscookien.

export const pushEnabled = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);
if (pushEnabled) webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);

export const endpointHash = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex');

/** Sender til alle brukerens abonnementer. Døde abonnementer (404/410) slettes. */
export async function sendToUser(userId: string, payload: PushPayload | { title: string; body: string; tag: string; url: string }) {
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  const result = { sent: 0, removed: 0, failed: 0 };
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
          TTL: 12 * 3600,
          urgency: 'normal',
          topic: payload.tag,
        });
        await db.update(pushSubscriptions).set({ lastSuccessAt: new Date() }).where(eq(pushSubscriptions.id, s.id));
        result.sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
          result.removed++;
        } else {
          console.error(`push feilet (${status ?? 'ukjent'}) for abonnement ${s.id}:`, (err as Error).message);
          result.failed++;
        }
      }
    }),
  );
  return result;
}

/** Én runde: send dagens varsel til brukere som har passert notifyTime */
export async function pushTick(now = new Date()) {
  const users = await db
    .selectDistinct({
      userId: userSettings.userId,
      timezone: userSettings.timezone,
      notifyTime: userSettings.notifyTime,
      lastNotifiedOn: userSettings.lastNotifiedOn,
      awayFrom: userSettings.awayFrom,
      awayUntil: userSettings.awayUntil,
    })
    .from(userSettings)
    .innerJoin(pushSubscriptions, eq(pushSubscriptions.userId, userSettings.userId));

  for (const u of users) {
    try {
      const { send, today } = shouldNotify(now, u.timezone, u.notifyTime, u.lastNotifiedOn);
      if (!send) continue;
      // Hjemmet er borte: ikke noe daglig varsel
      if (awayNow(u, today)) continue;
      // Merk som sendt før sending: heller ett tapt varsel enn to ved omstart eller overlappende tikk
      const [res] = await db
        .update(userSettings)
        .set({ lastNotifiedOn: today })
        .where(and(eq(userSettings.userId, u.userId), or(isNull(userSettings.lastNotifiedOn), ne(userSettings.lastNotifiedOn, today))));
      if (res.affectedRows === 0) continue;
      const frost = await frostFor(u.userId).catch(() => null); // været er et tillegg, aldri en grunn til å miste varselet
      const measured = await measuredFrost(u.userId, today)
        .then((m) => m && measuredFrostLine(m.places))
        .catch(() => null); // Netatmo er også et tillegg
      const heat = await heatPlaces(u.userId, today).catch(() => []); // hetebølge fra Netatmo, også et tillegg
      const dormancy = await dormancySuggestions(u.userId, today).then(dormancyLines).catch(() => []); // forslag om dvale, også et tillegg
      const frostText = [frost && frostLine(frost, frost.plantCount, frost.timezone, frost.reason === 'streng'), measured, heatLine(heat), ...dormancy].filter(Boolean).join('\n') || null;
      const payload = dailySummary(await dueTasks(u.userId, today, today), frostText);
      if (payload) await sendToUser(u.userId, payload);
    } catch (err) {
      console.error(`push-tikk feilet for bruker ${u.userId}:`, err);
    }
  }
}

export function startPushTicker() {
  if (!pushEnabled) {
    console.log('Push er av: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY og VAPID_SUBJECT mangler i .env');
    return;
  }
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await pushTick();
    } catch (err) {
      console.error('push-tikk feilet:', err);
    } finally {
      running = false;
    }
  };
  setInterval(tick, 60_000);
  void tick();
}
