import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../db/client';
import { events, schedules, userSettings } from '../db/schema';
import { addDays, ONE_OFF, userToday } from './due';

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
        changes: { schedule: { from, to } },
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
export async function snoozeSchedules(userId: string, own: Map<string, Schedule>, days?: number) {
  const [today, settings] = await Promise.all([userToday(userId), settingsFor(userId)]);
  const until = addDays(today, days ?? settings?.defaultSnoozeDays ?? 2);
  const previous = [...own.values()].map((s) => ({ scheduleId: s.id, snoozedUntil: s.snoozedUntil }));
  await db
    .update(schedules)
    .set({ snoozedUntil: until })
    .where(and(eq(schedules.userId, userId), inArray(schedules.id, [...own.keys()])));
  return { until, previous };
}
