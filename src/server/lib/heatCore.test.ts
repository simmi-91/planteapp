// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEAT, heatLevel, heatLine } from './heatCore';

const today = '2026-07-20';
const shift = (days: number) => {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** 60 normale dager (dag -63 til -4) og 3 siste dager (dag -3 til -1), pluss dagens ufullstendige */
const series = (normal: number, recent: number, todayTemp = 40) => [
  ...Array.from({ length: 60 }, (_, i) => ({ date: shift(-63 + i), tempAvg: normal })),
  ...[-3, -2, -1].map((d) => ({ date: shift(d), tempAvg: recent })),
  { date: today, tempAvg: todayTemp },
];

test('heatLevel: inne, avvik fra eget normalnivå', () => {
  assert.equal(heatLevel(series(25, 26), today, false), null); // +1 °C er ikke hete
  assert.deepEqual(heatLevel(series(25, 28.5), today, false), { level: 'varmt', recent: 28.5, normal: 25, delta: 3.5, factor: HEAT.warmFactor });
  assert.equal(heatLevel(series(25, 31), today, false)?.level, 'hetebølge');
});

test('heatLevel: under minimum er det ikke hete, selv med stort avvik', () => {
  assert.equal(heatLevel(series(18, 23), today, false), null); // inne under 25 °C
  assert.equal(heatLevel(series(14, 19), today, true), null); // ute under 20 °C
  assert.equal(heatLevel(series(15, 21), today, true)?.level, 'hetebølge'); // ute over 20 °C og +6
});

test('heatLevel: dagens ufullstendige dag og for lite data teller ikke', () => {
  assert.equal(heatLevel(series(25, 25, 45), today, false), null);
  const few = series(25, 31).filter((d, i) => i % 3 === 0); // for få normale dager
  assert.equal(heatLevel(few, today, false), null);
  const noRecent = series(25, 31).filter((d) => d.date < shift(-2) || d.date === today);
  assert.equal(heatLevel(noRecent, today, false), null);
});

test('heatLine: tekst til morgenvarselet', () => {
  assert.equal(heatLine([]), null);
  assert.equal(heatLine([{ name: 'Kontor', level: 'hetebølge', recent: 29.4 }]), 'Hetebølge i Kontor (29,4 °C): vanning oftere');
  assert.equal(
    heatLine([
      { name: 'Kontor', level: 'hetebølge', recent: 29.4 },
      { name: 'Stue', level: 'varmt', recent: 27 },
    ]),
    'Hetebølge i Kontor (29,4 °C), varmere enn vanlig i Stue: vanning oftere',
  );
  assert.equal(heatLine([{ name: 'Stue', level: 'varmt', recent: 27 }]), 'Varmere enn vanlig i Stue: vanning oftere');
});
