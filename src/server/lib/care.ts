import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../db/client';
import { events, plants, schedules, userSettings } from '../db/schema';
import { addDays, ONE_OFF, userToday } from './due';
import { factorText, nextLearnedFactor, type LearnAnswer } from './learning';
import { wakePlant } from './lifecycle';

// Fullfør og utsett, felles for /tasks og handlingsknappene i push-varselet

export type DoneItem = { scheduleId: string; occurredOn?: string; note?: string; fertilizerId?: string | null };
export type Schedule = typeof schedules.$inferSelect;

/** Brukerens schedules med gitte id-er, eller null hvis noen mangler / tilhører andre */
export async function ownSchedules(userId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  const rows = await db
    .select()
    .from(schedules)
    .where(and(eq(schedules.userId, userId), inArray(schedules.id, unique)));
  return rows.length === unique.length ? new Map(rows.map((r) => [r.id, r])) : null;
}

export const settingsFor = async (userId: string) =>
  (await db.select().from(userSettings).where(eq(userSettings.userId, userId)))[0];

/** Logger stell for hver oppgave og nullstiller utsettelsen. `own` må komme fra ownSchedules. */
export async function completeSchedules(
  userId: string,
  own: Map<string, Schedule>,
  items: DoneItem[],
  outcome: 'utført' | 'hoppet-over',
  source: 'app' | 'push',
) {
  const [today, settings] = await Promise.all([userToday(userId), settingsFor(userId)]);
  const eventIds: string[] = [];
  await db.transaction(async (tx) => {
    for (const item of items) {
      const s = own.get(item.scheduleId)!;
      const from = { scheduleId: s.id, dueOn: s.dueOn, snoozedUntil: s.snoozedUntil };
      const to = { scheduleId: s.id, dueOn: ONE_OFF.includes(s.taskType) ? null : s.dueOn, snoozedUntil: null };
      // Gjødsling uten valgt gjødsel bruker standardgjødselen; null = eksplisitt ingen
      let fertilizerId = item.fertilizerId ?? null;
      if (s.taskType === 'gjødsling' && outcome === 'utført' && item.fertilizerId === undefined) {
        fertilizerId = settings?.defaultFertilizerId ?? null;
      }
      // Fullført vekk-opp vekker planten; endringen lagres på hendelsen så angre setter den tilbake
      const woke = s.taskType === 'vekk-opp' && outcome === 'utført' ? await wakePlant(tx, userId, s.plantId) : {};
      const id = randomUUID();
      await tx.insert(events).values({
        id,
        userId,
        plantId: s.plantId,
        kind: 'stell',
        type: s.taskType,
        outcome,
        occurredOn: item.occurredOn ?? today,
        note: item.note || null,
        fertilizerId,
        changes: { schedule: { from, to }, ...woke },
        source,
      });
      await tx
        .update(schedules)
        .set({ dueOn: to.dueOn, snoozedUntil: null })
        .where(and(eq(schedules.id, s.id), eq(schedules.userId, userId)));
      eventIds.push(id);
    }
  });
  return eventIds;
}

/** Utsetter til i dag + `days` (standard fra innstillingene). Returnerer forrige verdi for angre. */
export async function snoozeSchedules(userId: string, own: Map<string, Schedule>, days?: number, untilDate?: string) {
  const [today, settings] = await Promise.all([userToday(userId), settingsFor(userId)]);
  const until = untilDate ?? addDays(today, days ?? settings?.defaultSnoozeDays ?? 2);
  const previous = [...own.values()].map((s) => ({ scheduleId: s.id, snoozedUntil: s.snoozedUntil }));
  await db
    .update(schedules)
    .set({ snoozedUntil: until })
    .where(and(eq(schedules.userId, userId), inArray(schedules.id, [...own.keys()])));
  return { until, previous };
}

type ScheduleChange = { from: Record<string, unknown>; to: Record<string, unknown> };
type LearnResult = { learnedFactor: number; previous: number } | { error: string; status: 400 | 404 | 409 };

/**
 * Svar på «Var jorden tørr?» (etter tidlig vanning, med eventId) eller «Er jorden fortsatt fuktig?» (etter utsett).
 * Ved tidlig vanning lagres svaret i events.soilWasDry, og forrige faktor i events.changes.schedule.from,
 * så angre av vanningen også angrer læringen.
 */
export async function learnFromAnswer(userId: string, scheduleId: string, answer: LearnAnswer, eventId?: string): Promise<LearnResult> {
  return db.transaction(async (tx): Promise<LearnResult> => {
    const [s] = await tx
      .select()
      .from(schedules)
      .where(and(eq(schedules.id, scheduleId), eq(schedules.userId, userId)))
      .for('update');
    if (!s) return { error: 'Fant ikke oppgaven', status: 404 };
    if (s.taskType !== 'vanning') return { error: 'Læring gjelder bare vanning', status: 400 };

    const previous = Number(s.learnedFactor);
    const learnedFactor = nextLearnedFactor(previous, answer);

    if (answer !== 'fuktig') {
      if (!eventId) return { error: 'Mangler eventId', status: 400 };
      const [e] = await tx
        .select()
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.userId, userId)))
        .for('update');
      const change = e?.changes?.schedule as ScheduleChange | undefined;
      if (!e || !change || e.kind !== 'stell' || e.type !== 'vanning' || change.from.scheduleId !== s.id) {
        return { error: 'Fant ikke vanningen', status: 404 };
      }
      if (e.soilWasDry !== null) return { error: 'Allerede besvart', status: 409 };
      const changes = {
        ...e.changes,
        schedule: {
          from: { ...change.from, learnedFactor: factorText(previous) },
          to: { ...change.to, learnedFactor: factorText(learnedFactor) },
        },
      };
      await tx.update(events).set({ soilWasDry: answer === 'tørr', changes }).where(eq(events.id, e.id));
    }
    if (learnedFactor !== previous) {
      await tx.update(schedules).set({ learnedFactor: factorText(learnedFactor) }).where(eq(schedules.id, s.id));
    }
    return { learnedFactor, previous };
  });
}

/** «Nullstill læring». False hvis planen ikke finnes for planten. */
export async function resetLearning(userId: string, plantId: string, scheduleId: string) {
  const [res] = await db
    .update(schedules)
    .set({ learnedFactor: '1.00' })
    .where(and(eq(schedules.id, scheduleId), eq(schedules.plantId, plantId), eq(schedules.userId, userId)));
  return res.affectedRows > 0;
}

export type BulkType = 'vanning' | 'gjødsling' | 'dusjing' | 'egen';

/**
 * Masseregistrering: samme stell for flere planter. Planter med plan av typen følger completeSchedules
 * (frist nullstilles); de andre får bare en stell-hendelse uten planendring. Returnerer null hvis noen plante mangler.
 */
export async function bulkCare(
  userId: string,
  plantIds: string[],
  opts: { taskType: BulkType; customLabel?: string; occurredOn?: string; fertilizerId?: string | null },
) {
  const ids = [...new Set(plantIds)];
  const found = await db
    .select({ id: plants.id })
    .from(plants)
    .where(and(eq(plants.userId, userId), inArray(plants.id, ids)));
  if (found.length !== ids.length) return null;

  const label = opts.customLabel?.trim() ?? '';
  const scheds = await db
    .select()
    .from(schedules)
    .where(and(eq(schedules.userId, userId), inArray(schedules.plantId, ids), eq(schedules.taskType, opts.taskType)));
  const byPlant = new Map<string, Schedule>();
  for (const sc of scheds) {
    if (opts.taskType === 'egen' && sc.customLabel !== label) continue;
    if (!byPlant.has(sc.plantId) || (sc.enabled && !byPlant.get(sc.plantId)!.enabled)) byPlant.set(sc.plantId, sc);
  }

  const items: DoneItem[] = [...byPlant.values()].map((sc) => ({
    scheduleId: sc.id,
    ...(opts.occurredOn && { occurredOn: opts.occurredOn }),
    ...(opts.taskType === 'gjødsling' && opts.fertilizerId !== undefined && { fertilizerId: opts.fertilizerId }),
  }));
  const eventIds = items.length
    ? await completeSchedules(userId, new Map(scheds.filter((x) => byPlant.get(x.plantId) === x).map((x) => [x.id, x])), items, 'utført', 'app')
    : [];

  const loose = ids.filter((id) => !byPlant.has(id));
  if (loose.length) {
    const [today, settings] = await Promise.all([userToday(userId), settingsFor(userId)]);
    const fertilizerId = opts.taskType === 'gjødsling' ? (opts.fertilizerId === undefined ? (settings?.defaultFertilizerId ?? null) : opts.fertilizerId) : null;
    const rows = loose.map((plantId) => ({
      id: randomUUID(),
      userId,
      plantId,
      kind: 'stell' as const,
      type: opts.taskType,
      outcome: 'utført' as const,
      occurredOn: opts.occurredOn ?? today,
      note: opts.taskType === 'egen' ? label || null : null,
      fertilizerId,
      source: 'app' as const,
    }));
    await db.insert(events).values(rows);
    eventIds.push(...rows.map((r) => r.id));
  }
  return eventIds;
}
