import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { locations, plants, userSettings, zones } from '../db/schema';
import { climateSummaries } from '../lib/climateSummary';
import { userToday } from '../lib/due';
import { GeminiError, geminiJson } from '../lib/gemini';
import { placementPrompt, placementSchema, rankZones } from '../lib/placement';
import { UUID_RE } from '../lib/validate';

// «Hvor kan den stå?»: Gemini rangerer brukerens soner for planten. Lagrer ingenting;
// «Flytt hit» i klienten bruker POST /plants/:id/events (milepælen Flyttet).

export const placementRoutes = new Hono<AuthEnv>().post('/:id/placement', async (c) => {
  const userId = c.get('user').id;
  const id = c.req.param('id');
  const [plant] = UUID_RE.test(id) ? await db.select().from(plants).where(and(eq(plants.id, id), eq(plants.userId, userId))) : [];
  if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);

  const list = await db
    .select({
      id: zones.id,
      name: zones.name,
      description: zones.description,
      locationName: locations.name,
      locationId: locations.id,
      isOutdoor: locations.isOutdoor,
      tempSummerAvg: locations.tempSummerAvg,
      tempWinterAvg: locations.tempWinterAvg,
      lightLevel: zones.lightLevel,
      windowDirection: zones.windowDirection,
      distanceToWindowCm: zones.distanceToWindowCm,
      luxSummer: zones.luxSummer,
      luxWinter: zones.luxWinter,
      humidity: zones.humidity,
      isRainExposed: zones.isRainExposed,
      hasGrowLight: zones.hasGrowLight,
      growLightHours: zones.growLightHours,
      hasHeatMat: zones.hasHeatMat,
      nearHeatSource: zones.nearHeatSource,
    })
    .from(zones)
    .innerJoin(locations, eq(locations.id, zones.locationId))
    .where(eq(zones.userId, userId))
    .orderBy(asc(locations.sortOrder), asc(zones.sortOrder));
  if (list.length === 0) return c.json({ error: 'Du har ingen soner ennå. Legg dem til under Innstillinger → Steder.' }, 400);

  const climates = await climateSummaries(userId, [...new Set(list.map((z) => z.locationId))], 30);
  const withClimate = list.map((z) => ({ ...z, climate: climates.get(z.locationId) ?? null }));
  const [s] = await db.select({ city: userSettings.city }).from(userSettings).where(eq(userSettings.userId, userId));
  const prompt = placementPrompt({ plant, zones: withClimate, currentZoneId: plant.zoneId, city: s?.city ?? null, today: await userToday(userId) });
  try {
    const reply = await geminiJson(userId, [{ role: 'user', parts: [{ text: prompt }] }], placementSchema);
    const ranked = rankZones(reply, list);
    if (ranked.length === 0) return c.json({ error: 'AI-svaret kunne ikke tolkes. Prøv igjen.' }, 502);
    const byId = new Map(list.map((z) => [z.id, z]));
    return c.json({
      zones: ranked.map((r) => ({ ...r, zoneName: byId.get(r.zoneId)!.name, locationName: byId.get(r.zoneId)!.locationName, current: r.zoneId === plant.zoneId })),
      note: reply.note,
    });
  } catch (e) {
    if (e instanceof GeminiError) return c.json({ error: e.message }, e.status as 429 | 502 | 503);
    throw e;
  }
});
