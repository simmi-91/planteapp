// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frostNotice, mergeNights } from './frostCore';

const date = '2026-12-10';
const shift = (days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** Netter fra `from` til og med natten før `date`, alle med samme laveste */
const nights = (from: number, min: number) => Array.from({ length: -from }, (_, i) => ({ date: shift(from + i), min }));

test('frostNotice: første frost etter mildvær varsles', () => {
  assert.equal(frostNotice([], date, -2), 'ny');
  assert.equal(frostNotice(nights(-14, 3), date, -2), 'ny');
  // Frost for 6 netter siden, mildt siden: ny igjen
  assert.equal(frostNotice([{ date: shift(-6), min: -3 }, ...nights(-5, 2)], date, -1), 'ny');
});

test('frostNotice: stabilt kaldt varsles ikke', () => {
  assert.equal(frostNotice(nights(-14, -3), date, -4), null);
  assert.equal(frostNotice([{ date: shift(-2), min: -1 }], date, -3), null);
  // Samme natt som er logget fra før teller ikke mot seg selv
  assert.equal(frostNotice([{ date, min: -2 }], date, -2), 'ny');
});

test('frostNotice: streng frost varsles selv om det har vært kaldt', () => {
  assert.equal(frostNotice(nights(-14, -2), date, -7), 'streng'); // 5 under den kaldeste
  assert.equal(frostNotice(nights(-14, -2), date, -6), null);
  assert.equal(frostNotice(nights(-14, -8), date, -10), 'streng'); // første gang under −10
  assert.equal(frostNotice([...nights(-14, -8), { date: shift(-3), min: -11 }], date, -12), null);
});

test('frostNotice: ikke frost er ikke frost', () => {
  assert.equal(frostNotice([], date, 0.5), null);
  assert.equal(frostNotice([], date, 0), 'ny');
});

test('mergeNights: laveste per dato, tomme hoppes over', () => {
  assert.deepEqual(
    mergeNights([
      { date: '2026-12-01', min: -1 },
      { date: '2026-12-01', min: -3 },
      { date: '2026-12-02', min: null },
      { date: '2026-12-02', min: 2 },
    ]),
    [
      { date: '2026-12-01', min: -3 },
      { date: '2026-12-02', min: 2 },
    ],
  );
});
