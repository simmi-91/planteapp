// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { schedules, tempAdjustments } from '../db/schema';
import { DRY_HUMIDITY, explainSchedule, mistingDecision, seasonOf } from './plan';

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
  skipNoticeFrom: null,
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

test('dusjing: ute → aldri, selv med lav sone og tørr måling', () => {
  const d = mistingDecision({ isOutdoor: true, humidity: 'lav', measuredHumidity: 20 }, 12);
  assert.deepEqual([d.misting, d.basis], [false, 'ute']);
});

test('dusjing: sonens luftfuktighet satt for hånd går foran målingen', () => {
  assert.deepEqual(mistingDecision({ isOutdoor: false, humidity: 'høy', measuredHumidity: 20 }, 12), { misting: false, basis: 'sone', reason: 'Sonen har høy luftfuktighet, ingen dusjing' });
  assert.deepEqual(mistingDecision({ isOutdoor: false, humidity: 'lav', measuredHumidity: 70 }, 6), { misting: true, basis: 'sone', reason: 'Sonen har lav luftfuktighet' });
  // «normal» er satt for hånd, men avgjør ikke: målingen bestemmer
  assert.equal(mistingDecision({ isOutdoor: false, humidity: 'normal', measuredHumidity: 30 }, 6).misting, true);
});

test('dusjing: målt snitt under grensen gir dusjing, ellers ikke (uavhengig av måned)', () => {
  assert.equal(DRY_HUMIDITY, 45);
  assert.deepEqual(mistingDecision({ isOutdoor: false, humidity: null, measuredHumidity: 38 }, 7), { misting: true, basis: 'målt', reason: 'Luften er tørr: 38 % siste 14 dager' });
  assert.equal(mistingDecision({ isOutdoor: false, humidity: null, measuredHumidity: 44 }, 7).misting, true);
  assert.deepEqual(mistingDecision({ isOutdoor: false, humidity: null, measuredHumidity: 45 }, 1), { misting: false, basis: 'målt', reason: 'Fuktig nok (45 %), ingen dusjing nå' });
  assert.equal(mistingDecision({ isOutdoor: false, humidity: null, measuredHumidity: 52 }, 12).misting, false);
});

test('dusjing: uten målinger følger kalenderen (oktober–april)', () => {
  for (const m of [10, 11, 12, 1, 2, 3, 4]) assert.deepEqual(mistingDecision({ isOutdoor: false, humidity: null }, m), { misting: true, basis: 'kalender', reason: 'Fyringssesong (ingen målinger)' });
  for (const m of [5, 6, 7, 8, 9]) assert.equal(mistingDecision({ isOutdoor: false, humidity: null, measuredHumidity: null }, m).misting, false);
});

test('explainSchedule: dusjing forklarer grunnen, andre typer har ingen misting', () => {
  const s = schedule({ taskType: 'dusjing', intervalDays: 3 });
  const e = explainSchedule(s, [], '2026-10-29', { isOutdoor: false, humidity: null, measuredHumidity: 38 })!;
  assert.equal(e.misting?.reason, 'Luften er tørr: 38 % siste 14 dager');
  assert.equal(explainSchedule(s, [], '2026-10-29', { isOutdoor: false, humidity: null })!.misting?.reason, 'Fyringssesong (ingen målinger)');
  assert.equal(explainSchedule(s, [], '2026-10-29')!.misting, undefined);
  assert.equal(explainSchedule(schedule(), [], '2026-10-29', { isOutdoor: false, humidity: null })!.misting, undefined);
});
