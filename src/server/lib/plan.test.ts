// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { schedules, tempAdjustments } from '../db/schema';
import { explainSchedule, seasonOf } from './plan';

type Schedule = typeof schedules.$inferSelect;
type Adjustment = typeof tempAdjustments.$inferSelect;

const schedule = (over: Partial<Schedule> = {}): Schedule => ({
  id: 's1',
  userId: 'u',
  plantId: 'p1',
  taskType: 'vanning',
  customLabel: '',
  intervalDays: 7,
  seasonalIntervals: null,
  dueOn: null,
  learnedFactor: '1.00',
  snoozedUntil: null,
  enabled: true,
  ...over,
});

const adjustment = (factor: string, reason: string, over: Partial<Adjustment> = {}): Adjustment => ({
  id: 'a1',
  userId: 'u',
  plantId: 'p1',
  eventId: null,
  taskType: 'vanning',
  factor,
  reason,
  endsOn: '2026-11-30',
  ...over,
});

test('uten sesong, læring eller justering er resultatet grunnintervallet', () => {
  const e = explainSchedule(schedule(), [], '2026-10-29')!;
  assert.deepEqual(e, { baseDays: 7, seasonal: null, learnedFactor: 1, learnedPercent: 0, adjustments: [], paused: false, resultDays: 7 });
});

test('sesongintervall, læring og midlertidig justering ganges sammen', () => {
  const s = schedule({ seasonalIntervals: [{ months: [11, 12, 1, 2], intervalDays: 14 }], learnedFactor: '0.90' });
  const e = explainSchedule(s, [adjustment('1.20', 'ompottet')], '2026-12-05')!;
  assert.deepEqual(e.seasonal, { days: 14, season: 'vinter' });
  assert.equal(e.learnedPercent, -10);
  assert.deepEqual(e.adjustments, [{ reason: 'ompottet', factor: 1.2, percent: 20, endsOn: '2026-11-30' }]);
  assert.equal(e.resultDays, 15); // 14 × 0,9 × 1,2 = 15,12
  // Utenfor sesongmånedene gjelder grunnintervallet
  assert.equal(explainSchedule(s, [], '2026-06-01')!.resultDays, 6); // 7 × 0,9 = 6,3
});

test('justeringer for andre planter eller typer teller ikke', () => {
  const adj = [adjustment('2.00', 'annen plante', { plantId: 'p2' }), adjustment('2.00', 'gjødsling', { taskType: 'gjødsling' })];
  assert.equal(explainSchedule(schedule(), adj, '2026-10-29')!.resultDays, 7);
});

test('faktor 0 er pause, og intervallet er aldri under 1 dag', () => {
  const e = explainSchedule(schedule(), [adjustment('0.00', 'nettopp ompottet')], '2026-10-29')!;
  assert.equal(e.paused, true);
  assert.equal(e.resultDays, null);
  assert.equal(explainSchedule(schedule({ intervalDays: 1, learnedFactor: '0.60' }), [], '2026-10-29')!.resultDays, 1);
});

test('engangsoppgaver har ingen forklaring', () => {
  assert.equal(explainSchedule(schedule({ taskType: 'ompotting', intervalDays: null, dueOn: '2027-03-01' }), [], '2026-10-29'), null);
  assert.equal(explainSchedule(schedule({ intervalDays: null }), [], '2026-10-29'), null);
});

test('årstiden følger flest måneder', () => {
  assert.equal(seasonOf([11, 12, 1, 2]), 'vinter');
  assert.equal(seasonOf([5, 6, 7, 8]), 'sommer');
  assert.equal(seasonOf([3, 4, 5]), 'vår');
  // Mars–oktober: like mange vår- og sommermåneder. I juli vinner sommer; i oktober (høst har færre) den første.
  assert.equal(seasonOf([3, 4, 5, 6, 7, 8, 9, 10], 7), 'sommer');
  assert.equal(seasonOf([3, 4, 5, 6, 7, 8, 9, 10], 10), 'vår');
});
