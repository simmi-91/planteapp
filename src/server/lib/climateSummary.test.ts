// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { climateLine } from './climateCore';

test('climateLine: temperatur og fuktighet, desimalkomma, null uten data', () => {
  const full = { days: 30, tempAvg: 23.6, tempMin: 22.5, tempMax: 25.5, humidityAvg: 38, humidityMin: 33, humidityMax: 43 };
  assert.equal(climateLine(full), 'Målt siste 30 dager (Netatmo): 22,5–25,5 °C, snitt 23,6 °C; fuktighet 33–43 %, snitt 38 %');
  assert.equal(climateLine({ ...full, humidityAvg: null }), 'Målt siste 30 dager (Netatmo): 22,5–25,5 °C, snitt 23,6 °C');
  assert.equal(climateLine({ ...full, tempAvg: null, humidityAvg: null }), null);
  assert.equal(climateLine(null), null);
  assert.equal(climateLine(undefined), null);
});
