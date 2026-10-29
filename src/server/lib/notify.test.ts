// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DueTask } from './due';
import { dailySummary, localNow, shouldNotify } from './notify';

test('klokka og datoen følger tidssonen, også rundt sommertid', () => {
  // 06:30 UTC = 07:30 i Oslo om vinteren, 08:30 om sommeren
  assert.deepEqual(localNow(new Date('2026-01-15T06:30:00Z'), 'Europe/Oslo'), { time: '07:30', today: '2026-01-15' });
  assert.deepEqual(localNow(new Date('2026-07-15T06:30:00Z'), 'Europe/Oslo'), { time: '08:30', today: '2026-07-15' });
  // Etter midnatt i Oslo er det fortsatt forrige dag i UTC
  assert.deepEqual(localNow(new Date('2026-07-15T23:30:00Z'), 'Europe/Oslo'), { time: '01:30', today: '2026-07-16' });
  assert.equal(localNow(new Date('2026-07-15T22:00:00Z'), 'Europe/Oslo').time, '00:00');
});

test('sender når notifyTime er passert og ikke allerede sendt i dag', () => {
  const at = (iso: string, last: string | null) => shouldNotify(new Date(iso), 'Europe/Oslo', '08:00', last).send;
  assert.equal(at('2026-01-15T06:59:00Z', null), false); // 07:59
  assert.equal(at('2026-01-15T07:00:00Z', null), true); // 08:00
  assert.equal(at('2026-01-15T12:00:00Z', '2026-01-14'), true); // sendt i går, serveren var nede i morges
  assert.equal(at('2026-01-15T12:00:00Z', '2026-01-15'), false); // allerede sendt i dag
  assert.equal(shouldNotify(new Date('2026-01-15T07:00:00Z'), 'Europe/Oslo', '08:00', null).today, '2026-01-15');
  // 07:00 UTC er 02:00 i New York
  assert.equal(shouldNotify(new Date('2026-01-15T07:00:00Z'), 'America/New_York', '08:00', null).send, false);
});

const task = (plantName: string, taskType: DueTask['taskType'], customLabel = '', plantId = plantName): DueTask => ({
  scheduleId: `${plantId}-${taskType}`,
  plantId,
  plantName,
  latinName: null,
  photoId: null,
  locationId: null,
  locationName: null,
  zoneName: null,
  potId: null,
  potName: null,
  taskType,
  customLabel,
  due: '2026-01-15',
  lastDone: null,
  oneOff: false,
});

test('oppsummering: vanning i tittelen, andre oppgaver gruppert', () => {
  assert.equal(dailySummary([]), null);
  const p = dailySummary([
    task('Monstera', 'vanning'),
    task('Ficus', 'vanning'),
    task('Calathea', 'vanning'),
    task('Pilea', 'vanning'),
    task('Monstera', 'gjødsling'),
    task('Ficus', 'egen', 'Tørk støv'),
  ])!;
  assert.equal(p.title, '4 planter trenger vann');
  assert.equal(p.body, 'Monstera, Ficus, Calathea og 1 til\nGjødsling: Monstera\nTørk støv: Ficus');
  assert.deepEqual(p.actions.map((a) => a.action), ['vannet', 'utsett']);
});

test('oppsummering uten vanning har bare «Utsett»', () => {
  const p = dailySummary([task('Monstera', 'gjødsling'), task('Ficus', 'gjødsling')])!;
  assert.equal(p.title, '2 oppgaver i dag');
  assert.equal(p.body, 'Gjødsling: Monstera og Ficus');
  assert.deepEqual(p.actions.map((a) => a.action), ['utsett']);
  assert.equal(dailySummary([task('Monstera', 'vanning')])!.title, '1 plante trenger vann');
});

test('planter med samme navn telles hver for seg, men navnet vises én gang', () => {
  const p = dailySummary([task('Tomat', 'vanning', '', 't1'), task('Tomat', 'vanning', '', 't2'), task('Basilikum', 'vanning')])!;
  assert.equal(p.title, '3 planter trenger vann');
  assert.equal(p.body, 'Tomat og Basilikum');
});
