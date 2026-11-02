// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandPath, climateSummary, linePath, tempScale, xFor, yFor, type ChartDay } from './climateChart';

const day = (date: string, tempMin: number | null, tempMax: number | null, tempAvg: number | null, humidityAvg: number | null = 40): ChartDay => ({
  date,
  tempMin,
  tempMax,
  tempAvg,
  humidityAvg,
});

test('skala: runder ut og sikrer minst fire graders spenn', () => {
  assert.deepEqual(tempScale([day('a', 22.3, 24.6, 23.5)]), { lo: 21, hi: 26 });
  assert.deepEqual(tempScale([day('a', -3.2, 8.9, 2)]), { lo: -4, hi: 9 });
  assert.equal(tempScale([day('a', null, null, null)]), null);
  assert.equal(tempScale([]), null);
});

test('yFor og xFor: 0 øverst, klemmer verdier utenfor', () => {
  const s = { lo: 0, hi: 10 };
  assert.equal(yFor(10, s, 100), 0);
  assert.equal(yFor(0, s, 100), 100);
  assert.equal(yFor(5, s, 100), 50);
  assert.equal(yFor(99, s, 100), 0);
  assert.equal(yFor(-99, s, 100), 100);
  assert.equal(xFor(0, 5, 100), 0);
  assert.equal(xFor(4, 5, 100), 100);
  assert.equal(xFor(0, 1, 100), 50);
});

test('linje og bånd hopper over hull', () => {
  const x = (i: number) => i * 10;
  const y = (v: number) => v;
  assert.equal(linePath([1, 2, null, 4], x, y), 'M0.0 1.0L10.0 2.0M30.0 4.0');
  const days = [day('a', 1, 3, 2), day('b', 2, 4, 3), day('c', null, null, null), day('d', 5, 6, 5)];
  assert.equal(bandPath(days, x, y), 'M0.0 3.0L10.0 4.0L10.0 2.0L0.0 1.0ZM30.0 6.0L30.0 5.0Z');
  assert.equal(bandPath([], x, y), '');
});

test('tekst: spenn, snitt og fuktighet', () => {
  const days = [day('a', 22, 25, 23.2, 36), day('b', 22.4, 24.6, 24, 40)];
  assert.equal(climateSummary(days), '22–25 °C, snitt 23,6 · fuktighet 38 %');
  assert.equal(climateSummary([day('a', -2.4, 4.1, 1, null)]), '−2–4 °C, snitt 1');
  assert.equal(climateSummary([day('a', null, null, null, 50)]), null);
});
