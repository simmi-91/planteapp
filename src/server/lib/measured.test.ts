// Kjør: pnpm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createMeasured, measuredFrostLine, MEASURED_TTL_MS, type MeasuredPlace } from './measuredCore';
import { flattenStations, NetatmoError, type StationsDataBody } from './netatmoCore';
import { dailySummary } from './notify';

const stations = JSON.parse(readFileSync(new URL('./fixtures/netatmo-stationsdata.json', import.meta.url), 'utf8')) as { body: StationsDataBody };
const modules = flattenStations(stations.body);
const balkong = { id: 'l1', name: 'Balkongen', netatmoModuleId: '02:00:00:00:00:02' };

test('målt: tom liste uten tilkobling og når noe feiler', async () => {
  const none = createMeasured({
    locations: async () => [balkong],
    modules: async () => {
      throw new NetatmoError(409, 'Netatmo er ikke tilkoblet.');
    },
  });
  assert.deepEqual(await none.places('u'), []);
  const broken = createMeasured({
    locations: async () => [balkong],
    modules: async () => {
      throw new Error('boom');
    },
  });
  assert.deepEqual(await broken.places('u'), []);
  const noLocs = createMeasured({
    locations: async () => [],
    modules: async () => {
      throw new Error('skal ikke kalles');
    },
  });
  assert.deepEqual(await noLocs.places('u'), []);
});

test('målt: verdier fra modulen og buffer på 10 minutter per bruker', async () => {
  let calls = 0;
  let t = 1_000_000;
  const m = createMeasured({
    locations: async () => [balkong],
    modules: async () => {
      calls++;
      return modules;
    },
    now: () => t,
  });
  const [p] = await m.places('u');
  assert.deepEqual([p.locationId, p.name, p.temperature, p.minTempToday], ['l1', 'Balkongen', -1.2, -2.5]);
  await m.places('u');
  assert.equal(calls, 1);
  await m.places('annen');
  assert.equal(calls, 2);
  t += MEASURED_TTL_MS + 1;
  await m.places('u');
  assert.equal(calls, 3);
});

test('målt: modul som ikke finnes gir ingen rad', async () => {
  const m = createMeasured({ locations: async () => [{ ...balkong, netatmoModuleId: 'ff:ff' }], modules: async () => modules });
  assert.deepEqual(await m.places('u'), []);
});

test('pushlinje: bare ved 0 °C eller lavere, med minustegn', () => {
  const place = (name: string, min: number | null): MeasuredPlace => ({ locationId: name, name, temperature: 1, minTempToday: min, measuredAt: null });
  assert.equal(measuredFrostLine([place('Balkongen', -2.4)]), 'Balkongen målte −2 °C i natt');
  assert.equal(measuredFrostLine([place('Balkongen', 0)]), 'Balkongen målte 0 °C i natt');
  assert.equal(measuredFrostLine([place('Balkongen', 1.2), place('Terrassen', null)]), null);
  assert.equal(measuredFrostLine([]), null);
  assert.equal(measuredFrostLine([place('A', -1), place('B', -5)]), 'B målte −5 °C i natt\nA målte −1 °C i natt');
  // Linja havner i det daglige varselet
  assert.equal(dailySummary([], measuredFrostLine([place('Balkongen', -2)]))!.title, 'Balkongen målte −2 °C i natt');
});
