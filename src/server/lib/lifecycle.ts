import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/client';
import { plants, schedules } from '../db/schema';
import { PLANT_FIELDS } from './milestones';

// Før/etter på planten (events.changes) og livsløpet: arkiv og dvale.
// Hendelser kan settes tilbake så lenge feltene fortsatt har «til»-verdien.

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Plant = typeof plants.$inferSelect;
export type Changes = Record<string, { from: unknown; to: unknown }>;
export type ScheduleState = { scheduleId?: string; dueOn: string | null; snoozedUntil: string | null };

/** Felt som kan settes tilbake: oppsettet (milepæler) og livsløpet (arkiv, dvale) */
export const RESTORABLE_FIELDS = [...PLANT_FIELDS, 'status', 'wakeUpOn', 'archivedAt', 'archiveNote'] as const;
export type RestorableField = (typeof RESTORABLE_FIELDS)[number];

/** Verdien slik den lagres i changes (datoer som ISO-streng) */
export const jsonValue = (v: unknown) => (v instanceof Date ? v.toISOString() : (v ?? null));

const dbValue = (f: RestorableField, v: unknown) => (f === 'archivedAt' && typeof v === 'string' ? new Date(v) : v);

export const sameValue = (a: unknown, b: unknown) => jsonValue(a) === jsonValue(b);

export function restorableFields(plant: Plant, changes: Changes | null) {
  if (!changes) return [];
  return RESTORABLE_FIELDS.filter((f) => f in changes && sameValue(plant[f], changes[f].to));
}

/** Endrer planten og gir changes for feltene som faktisk endret seg */
export async function applyPlantChanges(tx: Tx, plant: Plant, set: Partial<Record<RestorableField, unknown>>) {
  const changes: Changes = {};
  for (const f of RESTORABLE_FIELDS) {
    if (!(f in set)) continue;
    const to = jsonValue(set[f]);
    if (!sameValue(plant[f], to)) changes[f] = { from: jsonValue(plant[f]), to };
  }
  const update = Object.fromEntries(Object.entries(changes).map(([f, c]) => [f, dbValue(f as RestorableField, c.to)]));
  if (Object.keys(update).length) await tx.update(plants).set(update as Partial<Plant>).where(eq(plants.id, plant.id));
  return changes;
}

/** Setter feltene tilbake til «fra»-verdien der de ikke er endret siden. Returnerer feltene som ble satt tilbake. */
export async function restorePlantChanges(tx: Tx, userId: string, plantId: string, changes: Changes | null) {
  if (!changes) return [];
  const [plant] = await tx.select().from(plants).where(and(eq(plants.id, plantId), eq(plants.userId, userId)));
  if (!plant) return [];
  const fields = restorableFields(plant, changes);
  if (fields.length) {
    const update = Object.fromEntries(fields.map((f) => [f, dbValue(f, changes[f].from)]));
    await tx.update(plants).set(update as Partial<Plant>).where(eq(plants.id, plantId));
  }
  return fields;
}

/** Vekker planten fra dvale. Brukes av «Vekk opp» på plantesiden og når vekk-opp-oppgaven fullføres fra I dag. */
export async function wakePlant(tx: Tx, userId: string, plantId: string) {
  const [plant] = await tx.select().from(plants).where(and(eq(plants.id, plantId), eq(plants.userId, userId)));
  if (!plant || plant.status !== 'dvale') return {};
  return applyPlantChanges(tx, plant, { status: 'aktiv', wakeUpOn: null });
}

/** Setter fristen på vekk-opp-planen (lager den hvis den mangler). Gir før/etter for changes.schedule. */
export async function setWakeSchedule(tx: Tx, userId: string, plantId: string, dueOn: string | null) {
  const [s] = await tx
    .select()
    .from(schedules)
    .where(and(eq(schedules.plantId, plantId), eq(schedules.userId, userId), eq(schedules.taskType, 'vekk-opp'), eq(schedules.customLabel, '')));
  let id = s?.id;
  if (!s) {
    if (!dueOn) return null;
    id = randomUUID();
    await tx.insert(schedules).values({ id, userId, plantId, taskType: 'vekk-opp', dueOn, enabled: true });
  } else {
    await tx.update(schedules).set({ dueOn, snoozedUntil: null, enabled: true }).where(eq(schedules.id, s.id));
  }
  const from: ScheduleState = { scheduleId: id, dueOn: s?.dueOn ?? null, snoozedUntil: s?.snoozedUntil ?? null };
  const to: ScheduleState = { scheduleId: id, dueOn, snoozedUntil: null };
  return { from, to };
}

const WAKE_KEYWORDS = ['vekk', 'våkn'];

/**
 * Forslag til vekk-opp-dato fra AI-planens årsplan (som v1): den 1. i måneden der en oppføring
 * nevner å vekke planten, neste gang den måneden kommer. Brukeren bekrefter eller endrer datoen.
 */
export function suggestWakeUp(aiPlan: unknown, today: string) {
  const plan = (aiPlan as { annualPlan?: { month?: unknown; action?: unknown }[] } | null)?.annualPlan;
  if (!Array.isArray(plan)) return null;
  const entry = plan.find(
    (e) => typeof e.action === 'string' && typeof e.month === 'number' && WAKE_KEYWORDS.some((k) => (e.action as string).toLowerCase().includes(k)),
  );
  if (!entry) return null;
  const month = String(entry.month).padStart(2, '0');
  const year = Number(today.slice(0, 4));
  const date = `${year}-${month}-01`;
  return date > today ? date : `${year + 1}-${month}-01`;
}
