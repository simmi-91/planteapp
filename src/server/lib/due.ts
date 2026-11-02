import { and, eq, gte, isNull, max } from 'drizzle-orm';
import { db } from '../db/client';
import { events, locations, photos, plants, pots, schedules, tempAdjustments, userSettings, zones, type TaskType } from '../db/schema';
import { heatStatus, measuredHumidity } from './climateSummary';
import type { HeatInfo } from './heatCore';
import { intervalFor, mistingDecision, ONE_OFF, type Seasonal } from './plan';

export { DRY_HUMIDITY, explainSchedule, ONE_OFF, type PlanExplanation } from './plan';

// Se docs/design-hendelser-og-logg.md: det finnes ingen oppgaverader.
// Neste frist = siste stell av typen + intervall (sesong × læring × midlertidig justering),
// eller fast dato for engangsoppgaver. Utsett flytter fristen frem til snoozed_until.

export type DueTask = {
  scheduleId: string;
  plantId: string;
  plantName: string;
  latinName: string | null;
  photoId: string | null;
  locationId: string | null;
  locationName: string | null;
  zoneName: string | null;
  potId: string | null;
  potName: string | null;
  taskType: TaskType;
  customLabel: string;
  due: string;
  lastDone: string | null;
  oneOff: boolean;
};


/** Dagens dato (YYYY-MM-DD) i brukerens tidssone */
export function todayIn(timezone: string) {
  return new Date().toLocaleDateString('sv-SE', { timeZone: timezone });
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export type Away = { from: string; until: string };

/** Typene som hviler når hjemmet er borte (engangsoppgaver som ompotting vises som vanlig) */
export const AWAY_TYPES: TaskType[] = ['vanning', 'gjødsling', 'dusjing'];

/** Borte-perioden hvis den gjelder `today` */
export function awayNow(s: { awayFrom: string | null; awayUntil: string | null } | undefined, today: string): Away | null {
  return s?.awayFrom && s.awayUntil && s.awayFrom <= today && today <= s.awayUntil ? { from: s.awayFrom, until: s.awayUntil } : null;
}

export async function userToday(userId: string) {
  const [s] = await db.select({ timezone: userSettings.timezone }).from(userSettings).where(eq(userSettings.userId, userId));
  return todayIn(s?.timezone ?? 'Europe/Oslo');
}

/** Dusjing bare inne, og bare når luften er tørr (se mistingDecision i plan.ts) */
export function needsMisting(place: PlaceInfo, month: number) {
  return mistingDecision(place, month).misting;
}

type Schedule = typeof schedules.$inferSelect;
type Plant = typeof plants.$inferSelect;
type Adjustment = typeof tempAdjustments.$inferSelect;
/** `measuredHumidity`: målt snitt siste 14 dager (%), utelatt/null uten nok målinger */
export type PlaceInfo = {
  isOutdoor: boolean | null;
  humidity: 'lav' | 'normal' | 'høy' | null;
  potOnVacation: boolean | null;
  measuredHumidity?: number | null;
  /** Hetebølge eller varmere enn vanlig på stedet nå (bare vanning påvirkes) */
  heat?: HeatInfo | null;
};

/** Hvorfor en plan ikke gir frist nå */
export type DueSkip = 'avslått' | 'arkivert' | 'dvale' | 'ikke-dvale' | 'ferie' | 'ikke-nå' | 'pause' | 'ingen-dato';

export type ScheduleDue = {
  due: string | null;
  skip: DueSkip | null;
  /** Intervallet som gjelder nå (sesong × læring × midlertidig justering), null for engangsoppgaver */
  intervalNow: number | null;
  /** Sesongintervallet som gjelder denne måneden, hvis noen */
  seasonalNow: number | null;
};

/** Neste frist for én plan. `lastDone` er siste stell (inkl. hoppet over) av typen. */
export function scheduleDue(
  s: Schedule,
  p: Plant,
  place: PlaceInfo,
  lastDone: string | null,
  adjustments: Adjustment[],
  today: string,
): ScheduleDue {
  const month = Number(today.slice(5, 7));
  const seasonalNow = (s.seasonalIntervals as Seasonal)?.find((x) => x.months.includes(month))?.intervalDays ?? null;
  const oneOff = ONE_OFF.includes(s.taskType) || !s.intervalDays;
  const temp = adjustments.filter((a) => a.plantId === p.id && a.taskType === s.taskType);
  const heat = s.taskType === 'vanning' ? (place.heat?.factor ?? 1) : 1;
  const factor = temp.reduce((f, a) => f * Number(a.factor), Number(s.learnedFactor)) * heat;
  const intervalNow = oneOff ? null : intervalFor(s.intervalDays!, s.seasonalIntervals as Seasonal, month, factor || 1);
  const result = (due: string | null, skip: DueSkip | null): ScheduleDue => ({ due, skip, intervalNow, seasonalNow });

  if (!s.enabled) return result(null, 'avslått');
  if (p.archivedAt) return result(null, 'arkivert');
  // Dvale: bare vekk-opp. Ferie: ingen vanning (vanningssystem eller noen andre tar det).
  if (p.status === 'dvale' && s.taskType !== 'vekk-opp') return result(null, 'dvale');
  if (p.status !== 'dvale' && s.taskType === 'vekk-opp') return result(null, 'ikke-dvale');
  if (s.taskType === 'vanning' && (p.onVacation || place.potOnVacation)) return result(null, 'ferie');
  if (s.taskType === 'dusjing' && !needsMisting(place, month)) return result(null, 'ikke-nå');

  let due: string | null;
  if (oneOff) {
    due = s.dueOn;
  } else {
    if (temp.some((a) => Number(a.factor) === 0)) return result(null, 'pause');
    const from = lastDone ?? p.createdAt.toISOString().slice(0, 10);
    due = addDays(from, intervalNow!);
  }
  if (!due) return result(null, 'ingen-dato');
  if (s.snoozedUntil && s.snoozedUntil > due) due = s.snoozedUntil;
  return result(due, null);
}

/** Siste stell per plante og type: nøkkel `${plantId}:${type}` */
async function lastDoneMap(userId: string, plantId?: string) {
  const last = await db
    .select({ plantId: events.plantId, type: events.type, last: max(events.occurredOn) })
    .from(events)
    .where(and(eq(events.userId, userId), eq(events.kind, 'stell'), plantId ? eq(events.plantId, plantId) : undefined))
    .groupBy(events.plantId, events.type);
  return new Map(last.map((l) => [`${l.plantId}:${l.type}`, l.last]));
}

export const activeAdjustments = (userId: string, today: string, plantId?: string) =>
  db
    .select()
    .from(tempAdjustments)
    .where(
      and(eq(tempAdjustments.userId, userId), gte(tempAdjustments.endsOn, today), plantId ? eq(tempAdjustments.plantId, plantId) : undefined),
    );

/** Alle oppgaver med frist til og med `until`, sortert etter frist */
export async function dueTasks(userId: string, today: string, until: string): Promise<DueTask[]> {
  const [rows, lastDone, adjustments, [settings], humidityMap, heatMap] = await Promise.all([
    db
      .select({
        schedule: schedules,
        plant: plants,
        zoneName: zones.name,
        locationId: locations.id,
        locationName: locations.name,
        isOutdoor: locations.isOutdoor,
        humidity: zones.humidity,
        potOnVacation: pots.onVacation,
        potName: pots.name,
      })
      .from(schedules)
      .innerJoin(plants, eq(plants.id, schedules.plantId))
      .leftJoin(zones, eq(zones.id, plants.zoneId))
      .leftJoin(locations, eq(locations.id, zones.locationId))
      .leftJoin(pots, eq(pots.id, plants.potId))
      .where(and(eq(schedules.userId, userId), eq(schedules.enabled, true), isNull(plants.archivedAt))),
    lastDoneMap(userId),
    activeAdjustments(userId, today),
    db.select({ awayFrom: userSettings.awayFrom, awayUntil: userSettings.awayUntil }).from(userSettings).where(eq(userSettings.userId, userId)),
    measuredHumidity(userId, today),
    heatStatus(userId, today),
  ]);

  // Hjemmet er borte: det som forfaller til og med hjemkomstdagen skjules (og vises som forfalt etterpå)
  const away = awayNow(settings, today);

  const tasks: DueTask[] = [];
  for (const { schedule: s, plant: p, ...r } of rows) {
    const done = lastDone.get(`${p.id}:${s.taskType}`) ?? null;
    const place = { ...r, measuredHumidity: r.locationId ? humidityMap.get(r.locationId) : null, heat: r.locationId ? heatMap.get(r.locationId) : null };
    const { due } = scheduleDue(s, p, place, done, adjustments, today);
    if (!due || due > until) continue;
    if (away && due <= away.until && AWAY_TYPES.includes(s.taskType)) continue;

    tasks.push({
      scheduleId: s.id,
      plantId: p.id,
      plantName: p.name,
      latinName: p.latinName,
      photoId: p.coverPhotoId,
      locationId: r.locationId,
      locationName: r.locationName,
      zoneName: r.zoneName,
      potId: p.potId,
      potName: r.potName,
      taskType: s.taskType,
      customLabel: s.customLabel,
      due,
      lastDone: done,
      oneOff: ONE_OFF.includes(s.taskType),
    });
  }

  return tasks.sort((a, b) => a.due.localeCompare(b.due) || a.plantName.localeCompare(b.plantName, 'nb'));
}

export type PlantSchedule = Schedule & ScheduleDue & { lastDone: string | null };

/** Pleieplanen for én plante med beregnet neste frist (samme regler som dueTasks), også avslåtte */
export async function plantSchedules(userId: string, plant: Plant, place: PlaceInfo, today: string): Promise<PlantSchedule[]> {
  const [rows, lastDone, adjustments] = await Promise.all([
    db
      .select()
      .from(schedules)
      .where(and(eq(schedules.userId, userId), eq(schedules.plantId, plant.id))),
    lastDoneMap(userId, plant.id),
    activeAdjustments(userId, today, plant.id),
  ]);
  return rows.map((s) => {
    const done = lastDone.get(`${plant.id}:${s.taskType}`) ?? null;
    return { ...s, ...scheduleDue(s, plant, place, done, adjustments, today), lastDone: done };
  });
}

/** Sjekker at bildet tilhører brukeren */
export async function ownsPhoto(userId: string, photoId: string) {
  const [row] = await db.select({ id: photos.id }).from(photos).where(and(eq(photos.id, photoId), eq(photos.userId, userId)));
  return !!row;
}
