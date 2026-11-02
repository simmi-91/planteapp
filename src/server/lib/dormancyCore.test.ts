// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dormancyLines, suggestDormancy, type ClimateDay, type DormancyPlant, type DormancySuggestion } from './dormancyCore';
import { dailySummary } from './notify';

const AUTUMN = '2026-11-02';
const SPRING = '2026-04-20';
const shift = (today: string, days: number) => {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** n hele dager før `today`, med gitt snitt og laveste */
const days = (today: string, n: number, avg: number, min = avg - 3): ClimateDay[] =>
  Array.from({ length: n }, (_, i) => ({ date: shift(today, -(i + 1)), tempAvg: avg, tempMin: min }));
const place = (d: ClimateDay[]) => new Map([['L1', d]]);

const plant = (over: Partial<DormancyPlant> = {}): DormancyPlant => ({
  id: 'p1',
  name: 'Klatrevillvin',
  lifespan: 'staude',
  status: 'aktiv',
  wakeUpOn: null,
  locationId: 'L1',
  locationName: 'Balkong',
  ...over,
});

test('høst: kaldt snitt gir dvale for staude og arkiver for ettårig', () => {
  const r = suggestDormancy([plant(), plant({ id: 'p2', name: 'Tomat', lifespan: 'ettårig' })], place(days(AUTUMN, 7, 3.84, 1)), AUTUMN);
  assert.deepEqual(
    r.map((s) => [s.plantName, s.kind]),
    [
      ['Klatrevillvin', 'dvale'],
      ['Tomat', 'arkiver'],
    ],
  );
  assert.equal(r[0].reason, 'Snitt 3,8 °C på Balkong siste 7 dager');
});

test('høst: varmt nok gir ingen forslag, og planter uten levetid hoppes over', () => {
  assert.deepEqual(suggestDormancy([plant()], place(days(AUTUMN, 7, 7, 4)), AUTUMN), []);
  assert.deepEqual(suggestDormancy([plant({ lifespan: null })], place(days(AUTUMN, 7, 2)), AUTUMN), []);
});

test('høst: målt frost gir forslag selv om snittet er over grensen', () => {
  const d = days(AUTUMN, 7, 7, 3);
  d[3] = { ...d[3], tempMin: -2.1 }; // 2026-10-29
  const r = suggestDormancy([plant()], place(d), AUTUMN);
  assert.equal(r[0].kind, 'dvale');
  assert.equal(r[0].reason, 'Målt frost (−2,1 °C) natt til 29. okt. på Balkong');
});

test('for lite data: under 5 av 7 dager gir ingenting, i dag og eldre dager teller ikke', () => {
  assert.deepEqual(suggestDormancy([plant()], place(days(AUTUMN, 4, -3)), AUTUMN), []);
  assert.equal(suggestDormancy([plant()], place(days(AUTUMN, 5, 2)), AUTUMN).length, 1);
  const old = Array.from({ length: 7 }, (_, i) => ({ date: shift(AUTUMN, -(10 + i)), tempAvg: 1, tempMin: -4 }));
  assert.deepEqual(suggestDormancy([plant()], place([...old, { date: AUTUMN, tempAvg: 1, tempMin: -4 }]), AUTUMN), []);
  assert.deepEqual(suggestDormancy([plant()], new Map(), AUTUMN), []); // sted uten målinger
});

test('vår: planter i dvale kan vekkes når det er varmt, men ikke hvis datoen er nådd', () => {
  const warm = place(days(SPRING, 7, 10.2, 6));
  const sleeping = plant({ status: 'dvale', name: 'Påskelilje' });
  const r = suggestDormancy([sleeping], warm, SPRING);
  assert.equal(r[0].kind, 'vekk');
  assert.equal(r[0].reason, 'Snitt 10,2 °C på Balkong siste 7 dager');
  assert.deepEqual(suggestDormancy([{ ...sleeping, wakeUpOn: SPRING }], warm, SPRING), []);
  assert.deepEqual(suggestDormancy([{ ...sleeping, wakeUpOn: shift(SPRING, -3) }], warm, SPRING), []);
  assert.equal(suggestDormancy([{ ...sleeping, wakeUpOn: shift(SPRING, 5) }], warm, SPRING).length, 1);
  assert.deepEqual(suggestDormancy([sleeping], place(days(SPRING, 7, 6)), SPRING), []); // ikke varmt nok
  assert.deepEqual(suggestDormancy([plant()], warm, SPRING), []); // aktive planter vekkes ikke
});

test('årstid: ingen forslag midt på sommeren eller vinteren', () => {
  assert.deepEqual(suggestDormancy([plant()], place(days('2026-07-15', 7, 2)), '2026-07-15'), []);
  assert.deepEqual(suggestDormancy([plant({ status: 'dvale' })], place(days('2026-01-15', 7, 12)), '2026-01-15'), []);
});

test('morgenvarsel: linjer for dvale, arkivering og vekking', () => {
  const s = (plantName: string, kind: DormancySuggestion['kind']): DormancySuggestion => ({
    plantId: plantName,
    plantName,
    locationId: 'L1',
    locationName: 'Balkong',
    kind,
    reason: '',
  });
  assert.deepEqual(dormancyLines([]), []);
  assert.deepEqual(dormancyLines([s('Klatrevillvin', 'dvale')]), ['Klatrevillvin går trolig i dvale nå (se I dag)']);
  assert.deepEqual(dormancyLines([s('Tomat', 'arkiver')]), ['Tomat: sesongen er over']);
  assert.deepEqual(dormancyLines([s('Påskelilje', 'vekk')]), ['Påskelilje kan vekkes']);
  assert.deepEqual(dormancyLines([s('Rose', 'dvale'), s('Vin', 'dvale'), s('Tomat', 'arkiver'), s('Basilikum', 'arkiver')]), [
    'Rose og Vin går trolig i dvale nå (se I dag)',
    'Tomat og Basilikum: sesongen er over',
  ]);
  assert.deepEqual(dormancyLines(['a', 'b', 'c', 'd'].map((n) => s(n, 'dvale'))), ['4 planter går trolig i dvale nå (se I dag)']);
  // Linjene havner i varselet også når ingenting forfaller
  assert.equal(dailySummary([], dormancyLines([s('Tomat', 'arkiver')]).join('\n'))?.title, 'Tomat: sesongen er over');
});
