import { randomUUID } from 'node:crypto';
import { and, desc, eq, gte, isNotNull, max } from 'drizzle-orm';
import { db } from '../db/client';
import { climateDaily, locations, netatmoAccounts, userSettings } from '../db/schema';
import { addDays } from './due';
import { fetchFromDate, measureQuery, parseMeasure, SYNC_AFTER, seasonAverages, startOfDayUnix, type ApiFn, type ClimateDay } from './climateCore';
import { netatmoGet, NetatmoError } from './netatmo';
import { localNow } from './notify';

export * from './climateCore';
export * from './climateSummary';

// Daglige klimaverdier fra Netatmo (getmeasure, scale 1day), lagret i climate_daily.
//
// ANTAKELSER (1 og 2 bekreftet mot ekte data 2026-11-02: Soverom 1. nov stemte med Netatmo-appen,
// og snittet lå mellom min og maks for alle dager):
//  1. Tidsstempelet til en dag (nøkkelen i body) er starten på dagen i stasjonens tidssone.
//     Vi gjør det om til dato i brukerens tidssone (userSettings.timezone), som antas å være samme sone.
//  2. `temperature` og `humidity` ved scale=1day er døgnsnittet.
//  3. Dagens rad er delvis (date_end = nå) og skrives over ved neste henting (vi henter siste dato minus 2 dager).

const dec = (n: number | null) => (n == null ? null : n.toFixed(1));

async function userTimezone(userId: string) {
  const [s] = await db.select({ timezone: userSettings.timezone }).from(userSettings).where(eq(userSettings.userId, userId));
  return s?.timezone ?? 'Europe/Oslo';
}

/** Henter og lagrer ett sted. Returnerer antall dager skrevet. */
async function syncLocation(
  userId: string,
  loc: { id: string; netatmoModuleId: string; netatmoDeviceId: string },
  timezone: string,
  api: ApiFn,
  now: Date,
) {
  const today = localNow(now, timezone).today;
  const [{ last }] = await db.select({ last: max(climateDaily.date) }).from(climateDaily).where(eq(climateDaily.locationId, loc.id));
  const begin = startOfDayUnix(fetchFromDate(today, last), timezone);
  const res = await api<unknown>(userId, '/api/getmeasure', measureQuery(loc.netatmoDeviceId, loc.netatmoModuleId, begin, Math.floor(now.getTime() / 1000)));
  const days = parseMeasure(res, timezone);

  for (const d of days) {
    const values = {
      tempMin: dec(d.tempMin),
      tempMax: dec(d.tempMax),
      tempAvg: dec(d.tempAvg),
      humidityMin: d.humidityMin,
      humidityMax: d.humidityMax,
      humidityAvg: d.humidityAvg,
    };
    await db
      .insert(climateDaily)
      .values({ id: randomUUID(), userId, locationId: loc.id, date: d.date, ...values })
      .onDuplicateKeyUpdate({ set: values });
  }

  // Sesongsnitt fra siste 365 dager
  const rows = await db
    .select({ date: climateDaily.date, tempAvg: climateDaily.tempAvg })
    .from(climateDaily)
    .where(and(eq(climateDaily.locationId, loc.id), gte(climateDaily.date, addDays(today, -365))));
  const { summer, winter } = seasonAverages(rows.map((r) => ({ date: r.date, tempAvg: r.tempAvg == null ? null : Number(r.tempAvg) })));
  const set: { tempSummerAvg?: string; tempWinterAvg?: string } = {};
  if (summer != null) set.tempSummerAvg = summer.toFixed(1);
  if (winter != null) set.tempWinterAvg = winter.toFixed(1);
  if (Object.keys(set).length) await db.update(locations).set(set).where(eq(locations.id, loc.id));
  return days.length;
}

const errorText = (err: unknown) => (err instanceof NetatmoError ? err.message : 'Netatmo svarte ikke som forventet');

/**
 * Henter klimadata for alle brukerens steder med modul. Ett sted som feiler stopper ikke de andre.
 * Kaster (NetatmoError beholdes) bare når alle stedene feilet, slik at ruten kan gi samme status videre.
 */
export async function syncUser(userId: string, api: ApiFn = netatmoGet, now = new Date()) {
  const timezone = await userTimezone(userId);
  const locs = await db
    .select({ id: locations.id, name: locations.name, netatmoModuleId: locations.netatmoModuleId, netatmoDeviceId: locations.netatmoDeviceId })
    .from(locations)
    .where(and(eq(locations.userId, userId), isNotNull(locations.netatmoModuleId), isNotNull(locations.netatmoDeviceId)));

  let okLocations = 0;
  let days = 0;
  const errors: { name: string; err: unknown }[] = [];
  for (const l of locs) {
    try {
      days += await syncLocation(userId, { id: l.id, netatmoModuleId: l.netatmoModuleId!, netatmoDeviceId: l.netatmoDeviceId! }, timezone, api, now);
      okLocations++;
    } catch (err) {
      errors.push({ name: l.name, err });
      console.error(`klimasynk feilet for sted ${l.id}:`, err);
    }
  }

  const lastError = errors.length
    ? `Kunne ikke hente data for ${errors.map((e) => e.name).join(', ')}: ${errorText(errors[0].err)}`.slice(0, 500)
    : null;
  await db
    .update(netatmoAccounts)
    .set(lastError ? { lastError } : { lastSyncAt: now, lastError: null })
    .where(eq(netatmoAccounts.userId, userId));

  if (errors.length && okLocations === 0) throw errors[0].err;
  return { locations: okLocations, days };
}

/** Én tikk: synk brukere med Netatmo-konto som ikke er synket i dag og der klokka har passert 03:30 */
export async function climateTick(api: ApiFn = netatmoGet, now = new Date(), lastAttempt = new Map<string, number>()) {
  const rows = await db
    .select({ userId: netatmoAccounts.userId, lastSyncAt: netatmoAccounts.lastSyncAt, timezone: userSettings.timezone })
    .from(netatmoAccounts)
    .leftJoin(userSettings, eq(userSettings.userId, netatmoAccounts.userId));
  const done: string[] = [];
  for (const u of rows) {
    try {
      const tz = u.timezone ?? 'Europe/Oslo';
      const { time, today } = localNow(now, tz);
      if (time < SYNC_AFTER) continue;
      if (u.lastSyncAt && localNow(u.lastSyncAt, tz).today === today) continue;
      // Ved feil: ikke oftere enn en gang i timen
      if (now.getTime() - (lastAttempt.get(u.userId) ?? 0) < 3_600_000) continue;
      lastAttempt.set(u.userId, now.getTime());
      await syncUser(u.userId, api, now);
      done.push(u.userId);
    } catch (err) {
      console.error(`klimatikk feilet for bruker ${u.userId}:`, err);
    }
  }
  return done;
}

export function startClimateTicker() {
  let running = false;
  const lastAttempt = new Map<string, number>();
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await climateTick(netatmoGet, new Date(), lastAttempt);
    } catch (err) {
      console.error('klima-tikk feilet:', err);
    } finally {
      running = false;
    }
  };
  setInterval(tick, 10 * 60_000);
  void tick();
}

/** Siste dager for et sted, eldst først, med tall (ikke desimalstrenger) */
export async function climateDays(locationId: string, days: number): Promise<ClimateDay[]> {
  const rows = await db.select().from(climateDaily).where(eq(climateDaily.locationId, locationId)).orderBy(desc(climateDaily.date)).limit(days);
  const n = (s: string | null) => (s == null ? null : Number(s));
  return rows.reverse().map((r) => ({
    date: r.date,
    tempMin: n(r.tempMin),
    tempMax: n(r.tempMax),
    tempAvg: n(r.tempAvg),
    humidityMin: r.humidityMin,
    humidityMax: r.humidityMax,
    humidityAvg: r.humidityAvg,
  }));
}
