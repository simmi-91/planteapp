// Kjør: pnpm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { computeForecast, frostLine, type MetResponse } from './forecast';
import { dailySummary } from './notify';

// Lagret respons fra met.no (Oslo, 2026-10-29), kuttet ned til feltene vi bruker
const fixture = JSON.parse(readFileSync(new URL('./fixtures/met-oslo.json', import.meta.url), 'utf8')) as MetResponse;
const now = new Date('2026-10-29T12:30:00Z');
const clone = () => structuredClone(fixture);
const TZ = 'Europe/Oslo';

test('dager: i dag og tre dager frem, med min/maks og symbol', () => {
  const { days } = computeForecast(clone(), now, TZ);
  assert.deepEqual(days.map((d) => d.date), ['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01']);
  for (const d of days) {
    assert.ok(d.min <= d.max);
    assert.ok(d.precipMm >= 0);
    assert.ok(d.symbol);
  }
});

test('frost: finner laveste temperatur under 2 °C de neste 48 timene', () => {
  const res = clone();
  for (const e of res.properties.timeseries) e.data.instant.details.air_temperature = 6;
  const night = res.properties.timeseries.find((e) => e.time === '2026-10-30T23:00:00Z')!;
  night.data.instant.details.air_temperature = -3.4;
  assert.deepEqual(computeForecast(res, now, TZ).frost, { minTemp: -3, at: '2026-10-30T23:00:00Z' });
});

test('frost: ingen varsel når det er varmere, eller når kulden er etter 48 timer', () => {
  const res = clone();
  for (const e of res.properties.timeseries) e.data.instant.details.air_temperature = 6;
  assert.equal(computeForecast(res, now, TZ).frost, null);
  const late = res.properties.timeseries.at(-1)!; // 2026-11-04
  late.data.instant.details.air_temperature = -5;
  assert.equal(computeForecast(res, now, TZ).frost, null);
  const inside = res.properties.timeseries.find((e) => e.time === '2026-10-31T03:00:00Z')!;
  inside.data.instant.details.air_temperature = -5;
  assert.equal(computeForecast(res, now, TZ).frost?.minTemp, -5);
});

test('regn: summerer nedbør de neste 24 timene', () => {
  const res = clone();
  for (const e of res.properties.timeseries) {
    if (e.data.next_1_hours) e.data.next_1_hours.details = { precipitation_amount: 0 };
    if (e.data.next_6_hours) e.data.next_6_hours.details = { precipitation_amount: 0 };
  }
  assert.equal(computeForecast(res, now, TZ).rain.next24hMm, 0);
  const t = now.getTime();
  const hours = res.properties.timeseries.filter((e) => e.data.next_1_hours && new Date(e.time).getTime() > t && new Date(e.time).getTime() < t + 24 * 3600_000);
  for (const e of hours.slice(0, 4)) e.data.next_1_hours!.details = { precipitation_amount: 2.1 };
  assert.equal(computeForecast(res, now, TZ).rain.next24hMm, 8.4);
});

test('frostLine: natt, dag og kveld får riktig ukedag', () => {
  // 2026-10-30 er en fredag
  assert.equal(frostLine({ minTemp: -3, at: '2026-10-30T03:00:00Z' }, 5, TZ), 'Frost natt til fredag (−3 °C): 5 uteplanter');
  assert.equal(frostLine({ minTemp: 1, at: '2026-10-30T20:00:00Z' }, 1, TZ), 'Frost natt til lørdag (1 °C): 1 uteplante');
  assert.equal(frostLine({ minTemp: 0, at: '2026-10-30T11:00:00Z' }, 0, TZ), 'Frost fredag (0 °C)');
});

test('daglig varsel: frostlinjen kommer med, også uten oppgaver', () => {
  const line = 'Frost natt til fredag (−3 °C): 5 uteplanter';
  assert.equal(dailySummary([], null), null);
  assert.equal(dailySummary([], line)?.title, line);
});
