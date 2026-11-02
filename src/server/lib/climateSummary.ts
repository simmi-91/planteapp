import { and, countDistinct, eq, gte, inArray, isNull, lte, ne } from 'drizzle-orm';
import { db } from '../db/client';
import { climateDaily, locations, plants, schedules, userSettings, zones } from '../db/schema';
import type { ClimateSummary } from './climateCore';
import { HEAT, heatLevel, type HeatInfo } from './heatCore';

// Oppsummering av målte klimaverdier (climate_daily) over de siste dagene. Re-eksportert fra climate.ts.
// Egen fil uten Netatmo-avhengigheter, så due.ts kan bruke den uten sirkelimport.

/** Minst så mange dager med fuktighetsmåling siste MEASURED_WINDOW_DAYS før målingene brukes til dusjing */
export const MEASURED_MIN_DAYS = 7;
export const MEASURED_WINDOW_DAYS = 14;

type Row = typeof climateDaily.$inferSelect;

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const nums = (xs: (string | number | null)[]) => xs.filter((x) => x != null).map(Number);
const avg = (xs: number[], digits: number) => (xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(digits)) : null);
const min = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
const max = (xs: number[]) => (xs.length ? Math.max(...xs) : null);

async function todayFor(userId: string) {
  const [s] = await db.select({ timezone: userSettings.timezone }).from(userSettings).where(eq(userSettings.userId, userId));
  return new Date().toLocaleDateString('sv-SE', { timeZone: s?.timezone ?? 'Europe/Oslo' });
}

/** Rader per sted for de siste `days` dagene (inkl. i dag). Bare brukerens egne rader. */
async function rowsByLocation(userId: string, locationIds: string[], days: number, today: string) {
  const map = new Map<string, Row[]>();
  if (!locationIds.length) return map;
  const rows = await db
    .select()
    .from(climateDaily)
    .where(
      and(
        eq(climateDaily.userId, userId),
        inArray(climateDaily.locationId, locationIds),
        gte(climateDaily.date, addDays(today, -(days - 1))),
        lte(climateDaily.date, today),
      ),
    );
  for (const r of rows) map.set(r.locationId, [...(map.get(r.locationId) ?? []), r]);
  return map;
}

function summarize(rows: Row[]): ClimateSummary {
  return {
    days: rows.length,
    tempAvg: avg(nums(rows.map((r) => r.tempAvg)), 1),
    tempMin: min(nums(rows.map((r) => r.tempMin))),
    tempMax: max(nums(rows.map((r) => r.tempMax))),
    humidityAvg: avg(nums(rows.map((r) => r.humidityAvg)), 0),
    humidityMin: min(nums(rows.map((r) => r.humidityMin))),
    humidityMax: max(nums(rows.map((r) => r.humidityMax))),
  };
}

/** Som climateSummary, men for flere steder i én spørring. Steder uten data utelates. */
export async function climateSummaries(userId: string, locationIds: string[], days: number, today?: string) {
  const by = await rowsByLocation(userId, locationIds, days, today ?? (await todayFor(userId)));
  return new Map([...by].map(([id, rows]) => [id, summarize(rows)]));
}

/** Målt klima for ett av brukerens steder siste `days` dager, eller null uten data */
export async function climateSummary(userId: string, locationId: string, days: number, today?: string): Promise<ClimateSummary | null> {
  return (await climateSummaries(userId, [locationId], days, today)).get(locationId) ?? null;
}

/**
 * Målt snittfuktighet (%) siste 14 dager per sted, én spørring. Bare steder med minst 7 dager med måling.
 * Uten `locationIds` brukes alle brukerens steder.
 */
export async function measuredHumidity(userId: string, today: string, locationIds?: string[]) {
  const ids = locationIds ?? (await db.select({ id: locations.id }).from(locations).where(eq(locations.userId, userId))).map((l) => l.id);
  const by = await rowsByLocation(userId, ids, MEASURED_WINDOW_DAYS, today);
  const out = new Map<string, number>();
  for (const [id, rows] of by) {
    const h = nums(rows.map((r) => r.humidityAvg));
    if (h.length >= MEASURED_MIN_DAYS) out.set(id, Math.round(h.reduce((a, b) => a + b, 0) / h.length));
  }
  return out;
}

export type HeatPlace = HeatInfo & { locationId: string; name: string };

/** Steder med hetebølge eller varmere enn vanlig nå (fra målte døgnsnitt), én spørring for alle steder */
export async function heatStatus(userId: string, today: string): Promise<Map<string, HeatPlace>> {
  const locs = await db.select({ id: locations.id, name: locations.name, isOutdoor: locations.isOutdoor }).from(locations).where(eq(locations.userId, userId));
  const by = await rowsByLocation(userId, locs.map((l) => l.id), HEAT.recentDays + HEAT.normalDays + 1, today);
  const out = new Map<string, HeatPlace>();
  for (const l of locs) {
    const days = (by.get(l.id) ?? []).map((r) => ({ date: r.date, tempAvg: r.tempAvg == null ? null : Number(r.tempAvg) }));
    const heat = heatLevel(days, today, l.isOutdoor);
    if (heat) out.set(l.id, { ...heat, locationId: l.id, name: l.name });
  }
  return out;
}

/** Hetebølge-steder med antall aktive planter som har vanning der (til I dag og morgenvarselet). Bare steder med planter. */
export async function heatPlaces(userId: string, today: string) {
  const heat = await heatStatus(userId, today);
  if (!heat.size) return [];
  const counts = await db
    .select({ locationId: zones.locationId, plants: countDistinct(plants.id) })
    .from(schedules)
    .innerJoin(plants, eq(plants.id, schedules.plantId))
    .innerJoin(zones, eq(zones.id, plants.zoneId))
    .where(
      and(
        eq(schedules.userId, userId),
        eq(schedules.taskType, 'vanning'),
        eq(schedules.enabled, true),
        isNull(plants.archivedAt),
        ne(plants.status, 'dvale'),
        inArray(zones.locationId, [...heat.keys()]),
      ),
    )
    .groupBy(zones.locationId);
  const byLoc = new Map(counts.map((c) => [c.locationId, Number(c.plants)]));
  return [...heat.values()].map((h) => ({ ...h, plants: byLoc.get(h.locationId) ?? 0 })).filter((h) => h.plants > 0);
}
