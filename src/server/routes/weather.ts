import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { userToday } from '../lib/due';
import { frostFor, measuredFrost } from '../lib/frost';
import { measuredPlaces } from '../lib/measured';
import { computeForecast, fetchMet, frostLine, rainSkippable, RAIN_LIMIT, reversePlace, searchPlaces, userPosition } from '../lib/weather';

const coord = z.object({ lat: z.coerce.number().min(-90).max(90), lon: z.coerce.number().min(-180).max(180) });

export const weatherRoutes = new Hono<AuthEnv>()
  .get('/', async (c) => {
    const userId = c.get('user').id;
    const pos = await userPosition(userId);
    if (!pos) return c.json({ unset: true as const });
    let forecast;
    try {
      forecast = computeForecast(await fetchMet(pos.lat, pos.lon), new Date(), pos.timezone);
    } catch {
      return c.json({ error: 'Kunne ikke hente været' }, 502);
    }
    const frost = await frostFor(userId).catch(() => null);
    const skippable = forecast.rain.next24hMm >= RAIN_LIMIT ? await rainSkippable(userId, await userToday(userId)) : [];
    return c.json({
      unset: false as const,
      place: pos.place,
      days: forecast.days,
      frost: frost && { minTemp: frost.minTemp, at: frost.at, plantCount: frost.plantCount, text: frostLine(frost, frost.plantCount, frost.timezone, frost.reason === 'streng') },
      rain: { next24hMm: forecast.rain.next24hMm, skippable },
    });
  })
  // Målt temperatur på ute-steder med Netatmo-modul (tom liste uten tilkobling), og målt frost i natt hvis den er verdt et varsel
  .get('/measured', async (c) => {
    const userId = c.get('user').id;
    const [places, frost] = await Promise.all([measuredPlaces(userId), measuredFrost(userId, await userToday(userId)).catch(() => null)]);
    return c.json({ places, frost: frost && { locationIds: frost.places.map((p) => p.locationId), severe: frost.reason === 'streng' } });
  })
  .get('/search', async (c) => {
    const q = (c.req.query('q') ?? '').trim();
    if (q.length < 2 || q.length > 100) return c.json({ error: 'Skriv minst to tegn' }, 400);
    try {
      return c.json({ places: await searchPlaces(q) });
    } catch {
      return c.json({ error: 'Stedssøket svarer ikke' }, 502);
    }
  })
  .get('/reverse', async (c) => {
    const parsed = coord.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    try {
      return c.json({ name: await reversePlace(parsed.data.lat, parsed.data.lon) });
    } catch {
      return c.json({ name: null });
    }
  });
