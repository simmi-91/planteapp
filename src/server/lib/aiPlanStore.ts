import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../db/client';
import { events, plants, schedules } from '../db/schema';
import { PLAN_TASKS, planDiff, sameState, targetState, type AiPlan, type CurrentPlan, type PlanTask, type ScheduleState } from './aiPlan';
import type { Changes, Tx } from './lifecycle';
import type { Seasonal } from './plan';

// Tar AI-planen i bruk (én transaksjon) og setter den tilbake når milepælen «Ny plan» slettes.
// events.changes.plan = { from: { aiPlan, schedules }, to: { generatedAt, schedules } }

type Row = typeof schedules.$inferSelect;
type Saved = ScheduleState & { scheduleId: string; snoozedUntil?: string | null };
type PlanChange = {
  from: { aiPlan: unknown; schedules: Partial<Record<PlanTask, Saved | null>> };
  to: { generatedAt: string; schedules: Partial<Record<PlanTask, ScheduleState & { scheduleId: string }>> };
};

const stateOf = (r: Row): ScheduleState => ({
  intervalDays: r.intervalDays,
  seasonalIntervals: (r.seasonalIntervals as Seasonal) ?? null,
  enabled: r.enabled,
  dueOn: r.dueOn,
  learnedFactor: r.learnedFactor,
});

/** Plantens planer for typene AI-planen styrer (uten egne oppgaver) */
export async function currentRows(tx: Tx | typeof db, userId: string, plantId: string) {
  const rows = await tx
    .select()
    .from(schedules)
    .where(and(eq(schedules.userId, userId), eq(schedules.plantId, plantId), eq(schedules.customLabel, ''), inArray(schedules.taskType, [...PLAN_TASKS])));
  return new Map(rows.map((r) => [r.taskType as PlanTask, r]));
}

export const currentPlan = (rows: Map<PlanTask, Row>): CurrentPlan => Object.fromEntries([...rows].map(([t, r]) => [t, stateOf(r)]));

/** Lagrer forslaget i plants.aiPlan, oppdaterer valgte deler og logger «Ny plan». */
export async function applyAiPlan(userId: string, plantId: string, plan: AiPlan, parts: PlanTask[], today: string) {
  return db.transaction(async (tx) => {
    const [plant] = await tx
      .select({ aiPlan: plants.aiPlan })
      .from(plants)
      .where(and(eq(plants.id, plantId), eq(plants.userId, userId)))
      .for('update');
    if (!plant) return null;
    const rows = await currentRows(tx, userId, plantId);
    const current = currentPlan(rows);
    const change: PlanChange = { from: { aiPlan: plant.aiPlan ?? null, schedules: {} }, to: { generatedAt: new Date().toISOString(), schedules: {} } };
    const lines: string[] = [];

    for (const item of planDiff(current, plan)) {
      if (!item.changed || !parts.includes(item.part)) continue;
      const to = targetState(item.part, current[item.part], plan)!;
      const row = rows.get(item.part);
      const values = {
        intervalDays: to.intervalDays,
        seasonalIntervals: to.seasonalIntervals,
        enabled: to.enabled,
        dueOn: to.dueOn,
        learnedFactor: to.learnedFactor,
        // Ny dato eller nytt intervall: gammel utsettelse gjelder ikke lenger
        snoozedUntil: null,
      };
      let id = row?.id;
      if (row) {
        await tx.update(schedules).set(values).where(eq(schedules.id, row.id));
      } else {
        id = randomUUID();
        await tx.insert(schedules).values({ id, userId, plantId, taskType: item.part, customLabel: '', ...values });
      }
      change.from.schedules[item.part] = row ? { scheduleId: row.id, ...stateOf(row), snoozedUntil: row.snoozedUntil } : null;
      change.to.schedules[item.part] = { scheduleId: id!, ...to };
      lines.push(`${label[item.part]}: ${item.from} → ${item.to}`);
    }

    const aiPlan = { ...plan, generatedAt: change.to.generatedAt, version: 2, applied: Object.keys(change.to.schedules) };
    await tx.update(plants).set({ aiPlan }).where(eq(plants.id, plantId));
    const eventId = randomUUID();
    await tx.insert(events).values({
      id: eventId,
      userId,
      plantId,
      kind: 'milepæl',
      type: 'ny-plan',
      occurredOn: today,
      note: lines.length ? lines.join('\n') : 'AI-plan lagret uten endringer i intervallene.',
      changes: { plan: change },
      source: 'app',
    });
    return { eventId, changed: Object.keys(change.to.schedules) as PlanTask[] };
  });
}

export const label: Record<PlanTask, string> = { vanning: 'Vanning', gjødsling: 'Gjødsling', dusjing: 'Dusjing', ompotting: 'Ompotting' };

const planChange = (changes: Changes | null) => (changes?.plan as PlanChange | undefined) ?? null;

/** Typene som fortsatt har planen «Ny plan» satte, og om AI-planen er den samme */
function restorableParts(rows: Map<PlanTask, Row>, aiPlan: unknown, change: PlanChange) {
  const parts = (Object.keys(change.to.schedules) as PlanTask[]).filter((t) => {
    const row = rows.get(t);
    return row && row.id === change.to.schedules[t]!.scheduleId && sameState(stateOf(row), change.to.schedules[t]);
  });
  const samePlan = (aiPlan as { generatedAt?: string } | null)?.generatedAt === change.to.generatedAt;
  return { parts, samePlan };
}

/** For plantesiden: kan «Ny plan» settes tilbake? */
export function planRestorable(rows: Row[], aiPlan: unknown, changes: Changes | null) {
  const change = planChange(changes);
  if (!change) return false;
  const map = new Map(rows.filter((r) => r.customLabel === '').map((r) => [r.taskType as PlanTask, r]));
  const { parts, samePlan } = restorableParts(map, aiPlan, change);
  return parts.length > 0 || samePlan;
}

/** Setter planene og AI-planen tilbake der de ikke er endret siden. Gir ['plan'] hvis noe ble satt tilbake. */
export async function restoreAiPlan(tx: Tx, userId: string, plantId: string, changes: Changes | null): Promise<'plan'[]> {
  const change = planChange(changes);
  if (!change) return [];
  const [plant] = await tx.select({ aiPlan: plants.aiPlan }).from(plants).where(and(eq(plants.id, plantId), eq(plants.userId, userId)));
  if (!plant) return [];
  const rows = await currentRows(tx, userId, plantId);
  const { parts, samePlan } = restorableParts(rows, plant.aiPlan, change);
  for (const t of parts) {
    const from = change.from.schedules[t] ?? null;
    const row = rows.get(t)!;
    if (!from) {
      // Planen ble laget av «Ny plan»
      await tx.delete(schedules).where(eq(schedules.id, row.id));
      continue;
    }
    await tx
      .update(schedules)
      .set({
        intervalDays: from.intervalDays,
        seasonalIntervals: from.seasonalIntervals,
        enabled: from.enabled,
        dueOn: from.dueOn,
        snoozedUntil: from.snoozedUntil ?? null,
        // Læring etter «Ny plan» gjaldt det nye intervallet; ellers tilbake til den gamle faktoren
        ...(row.learnedFactor === change.to.schedules[t]!.learnedFactor && { learnedFactor: from.learnedFactor }),
      })
      .where(eq(schedules.id, row.id));
  }
  if (samePlan) await tx.update(plants).set({ aiPlan: change.from.aiPlan ?? null }).where(eq(plants.id, plantId));
  return parts.length || samePlan ? ['plan'] : [];
}

