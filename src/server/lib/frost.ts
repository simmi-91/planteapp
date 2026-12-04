import { randomUUID } from 'node:crypto';
import { and, eq, gte } from 'drizzle-orm';
import { db } from '../db/client';
import { climateDaily, frostForecasts, locations } from '../db/schema';
import { addDays } from './due';
import { FROST, frostNotice, mergeNights, type FrostReason } from './frostCore';
import { measuredPlaces } from './measured';
import type { MeasuredPlace } from './measuredCore';
import { computeForecast, fetchMet, frostDate, outdoorPlants, userPosition } from './weather';

// Frostvarsel bare når det betyr noe (se frostCore.ts): det finnes uteplanter som ikke er i dvale,
// og frosten er ny eller streng. Nettene som har vært: målt på ute-steder (Netatmo) og meldt frost.

/** Laveste per natt fra og med `from`: målt ute (Netatmo) og meldt frost */
async function frostNights(userId: string, from: string) {
  const [measured, forecast] = await Promise.all([
    db
      .select({ date: climateDaily.date, min: climateDaily.tempMin })
      .from(climateDaily)
      .innerJoin(locations, eq(locations.id, climateDaily.locationId))
      .where(and(eq(climateDaily.userId, userId), eq(locations.isOutdoor, true), gte(climateDaily.date, from))),
    db
      .select({ date: frostForecasts.date, min: frostForecasts.minTemp })
      .from(frostForecasts)
      .where(and(eq(frostForecasts.userId, userId), gte(frostForecasts.date, from))),
  ]);
  return mergeNights([...measured.map((m) => ({ date: m.date, min: m.min == null ? null : Number(m.min) })), ...forecast]);
}

/** Meldt frost de neste 48 timene som er verdt et varsel, eller null. Lagrer natten uansett. */
export async function frostFor(userId: string, now = new Date()) {
  const pos = await userPosition(userId);
  if (!pos) return null;
  const { frost } = computeForecast(await fetchMet(pos.lat, pos.lon), now, pos.timezone);
  if (!frost) return null;
  const date = frostDate(frost.at, pos.timezone);
  await db
    .insert(frostForecasts)
    .values({ id: randomUUID(), userId, date, minTemp: frost.minTemp })
    .onDuplicateKeyUpdate({ set: { minTemp: frost.minTemp } });
  const [plants, nights] = await Promise.all([outdoorPlants(userId), frostNights(userId, addDays(date, -FROST.lookbackNights))]);
  if (!plants.length) return null;
  const reason = frostNotice(nights, date, frost.minTemp);
  return reason && { ...frost, plantCount: plants.length, timezone: pos.timezone, reason };
}

/** Målt frost i natt på ute-steder som er verdt et varsel, eller null */
export async function measuredFrost(userId: string, today: string): Promise<{ places: MeasuredPlace[]; reason: FrostReason } | null> {
  const cold = (await measuredPlaces(userId)).filter((p) => p.minTempToday != null && p.minTempToday <= 0);
  if (!cold.length) return null;
  const [plants, nights] = await Promise.all([outdoorPlants(userId), frostNights(userId, addDays(today, -FROST.lookbackNights))]);
  if (!plants.length) return null;
  const reason = frostNotice(nights, today, Math.min(...cold.map((p) => p.minTempToday!)));
  return reason && { places: cold, reason };
}
