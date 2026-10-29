import { and, eq, gte, isNull, max } from 'drizzle-orm';
import { db } from '../db/client';
import { events, locations, photos, plants, pots, schedules, tempAdjustments, userSettings, zones, type TaskType } from '../db/schema';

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
  taskType: TaskType;
  customLabel: string;
  due: string;
  lastDone: string | null;
  oneOff: boolean;
};

export const ONE_OFF: TaskType[] = ['ompotting', 'hypping', 'beskjæring', 'vekk-opp'];

/** Dagens dato (YYYY-MM-DD) i brukerens tidssone */
export function todayIn(timezone: string) {
  return new Date().toLocaleDateString('sv-SE', { timeZone: timezone });
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function userToday(userId: string) {
  const [s] = await db.select({ timezone: userSettings.timezone }).from(userSettings).where(eq(userSettings.userId, userId));
  return todayIn(s?.timezone ?? 'Europe/Oslo');
}

// Inneluften er tørr i fyringssesongen. Ute gir regn og dugg nok fukt.
const HEATING_MONTHS = [10, 11, 12, 1, 2, 3, 4];

/** Dusjing bare inne, og bare når luften er tørr: sonens luftfuktighet, ellers fyringssesongen */
function needsMisting(isOutdoor: boolean | null, humidity: 'lav' | 'normal' | 'høy' | null, month: number) {
  if (isOutdoor) return false;
  if (humidity === 'høy') return false;
  if (humidity === 'lav') return true;
  return HEATING_MONTHS.includes(month);
}

type Seasonal = { months: number[]; intervalDays: number }[] | null;

function intervalFor(base: number, seasonal: Seasonal, month: number, factor: number) {
  const days = seasonal?.find((s) => s.months.includes(month))?.intervalDays ?? base;
  return Math.max(1, Math.round(days * factor));
}

/** Alle oppgaver med frist til og med `until`, sortert etter frist */
export async function dueTasks(userId: string, today: string, until: string): Promise<DueTask[]> {
  const [rows, last, adjustments] = await Promise.all([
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
      })
      .from(schedules)
      .innerJoin(plants, eq(plants.id, schedules.plantId))
      .leftJoin(zones, eq(zones.id, plants.zoneId))
      .leftJoin(locations, eq(locations.id, zones.locationId))
      .leftJoin(pots, eq(pots.id, plants.potId))
      .where(and(eq(schedules.userId, userId), eq(schedules.enabled, true), isNull(plants.archivedAt))),
    db
      .select({ plantId: events.plantId, type: events.type, last: max(events.occurredOn) })
      .from(events)
      .where(and(eq(events.userId, userId), eq(events.kind, 'stell')))
      .groupBy(events.plantId, events.type),
    db.select().from(tempAdjustments).where(and(eq(tempAdjustments.userId, userId), gte(tempAdjustments.endsOn, today))),
  ]);

  const lastDone = new Map(last.map((l) => [`${l.plantId}:${l.type}`, l.last]));
  const month = Number(today.slice(5, 7));
  const tasks: DueTask[] = [];

  for (const { schedule: s, plant: p, ...r } of rows) {
    // Dvale: bare vekk-opp. Ferie: ingen vanning (vanningssystem eller noen andre tar det).
    if (p.status === 'dvale' && s.taskType !== 'vekk-opp') continue;
    if (p.status !== 'dvale' && s.taskType === 'vekk-opp') continue;
    if (s.taskType === 'vanning' && (p.onVacation || r.potOnVacation)) continue;
    if (s.taskType === 'dusjing' && !needsMisting(r.isOutdoor, r.humidity, month)) continue;

    const done = lastDone.get(`${p.id}:${s.taskType}`) ?? null;
    let due: string | null;
    if (ONE_OFF.includes(s.taskType) || !s.intervalDays) {
      due = s.dueOn;
    } else {
      const temp = adjustments.filter((a) => a.plantId === p.id && a.taskType === s.taskType);
      if (temp.some((a) => Number(a.factor) === 0)) continue;
      const factor = temp.reduce((f, a) => f * Number(a.factor), Number(s.learnedFactor));
      const from = done ?? p.createdAt.toISOString().slice(0, 10);
      due = addDays(from, intervalFor(s.intervalDays, s.seasonalIntervals as Seasonal, month, factor));
    }
    if (!due) continue;
    if (s.snoozedUntil && s.snoozedUntil > due) due = s.snoozedUntil;
    if (due > until) continue;

    tasks.push({
      scheduleId: s.id,
      plantId: p.id,
      plantName: p.name,
      latinName: p.latinName,
      photoId: p.coverPhotoId,
      locationId: r.locationId,
      locationName: r.locationName,
      zoneName: r.zoneName,
      taskType: s.taskType,
      customLabel: s.customLabel,
      due,
      lastDone: done,
      oneOff: ONE_OFF.includes(s.taskType),
    });
  }

  return tasks.sort((a, b) => a.due.localeCompare(b.due) || a.plantName.localeCompare(b.plantName, 'nb'));
}

/** Sjekker at bildet tilhører brukeren */
export async function ownsPhoto(userId: string, photoId: string) {
  const [row] = await db.select({ id: photos.id }).from(photos).where(and(eq(photos.id, photoId), eq(photos.userId, userId)));
  return !!row;
}
