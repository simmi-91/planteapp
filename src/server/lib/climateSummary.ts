import { and, eq, gte, inArray, lte } from 'drizzle-orm';
import { db } from '../db/client';
import { climateDaily, locations, userSettings } from '../db/schema';
import type { ClimateSummary } from './climateCore';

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
