// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placementPrompt, placementSchema, rankZones, type PlacementZone } from './placement';

const zone = (id: string, patch: Partial<PlacementZone> = {}): PlacementZone => ({
  id,
  name: `Sone ${id}`,
  description: null,
  locationName: 'Stua',
  isOutdoor: false,
  tempSummerAvg: null,
  tempWinterAvg: null,
  lightLevel: null,
  windowDirection: null,
  distanceToWindowCm: null,
  luxSummer: null,
  luxWinter: null,
  humidity: null,
  isRainExposed: false,
  hasGrowLight: false,
  growLightHours: null,
  hasHeatMat: false,
  nearHeatSource: false,
  ...patch,
});
const zones = [zone('a'), zone('b'), zone('c')];

test('skjema: gyldig svar, store bokstaver og engelsk normaliseres', () => {
  const r = placementSchema.parse({
    zones: [
      { ref: 'S1', fit: 'God', reason: 'Lyst vindu.' },
      { ref: 'S2', fit: 'poor', reason: 'For mørkt.' },
    ],
    note: '  ',
  });
  assert.deepEqual(
    r.zones.map((z) => z.fit),
    ['god', 'dårlig'],
  );
  assert.equal(r.note, null);
});

test('skjema: ukjent passform eller tom begrunnelse avvises', () => {
  assert.equal(placementSchema.safeParse({ zones: [{ ref: 'S1', fit: 'kanskje', reason: 'x' }] }).success, false);
  assert.equal(placementSchema.safeParse({ zones: [{ ref: 'S1', fit: 'god', reason: '' }] }).success, false);
  assert.equal(placementSchema.safeParse({ note: 'x' }).success, false);
});

test('rangering: ukjente og doble ref-er fjernes, sortert god → ok → dårlig', () => {
  const reply = placementSchema.parse({
    zones: [
      { ref: 'S3', fit: 'dårlig', reason: 'Kaldt.' },
      { ref: 'S9', fit: 'god', reason: 'Finnes ikke.' },
      { ref: 'S2', fit: 'ok', reason: 'Greit.' },
      { ref: 's1', fit: 'god', reason: 'Best.' },
      { ref: 'S2', fit: 'god', reason: 'Dobbel.' },
      { ref: 'a', fit: 'god', reason: 'ID i stedet for ref.' },
    ],
  });
  assert.deepEqual(rankZones(reply, zones), [
    { zoneId: 'a', fit: 'god', reason: 'Best.' },
    { zoneId: 'b', fit: 'ok', reason: 'Greit.' },
    { zoneId: 'c', fit: 'dårlig', reason: 'Kaldt.' },
  ]);
});

test('prompt: planten, sonene, nåværende sone, by og måned', () => {
  const p = placementPrompt({
    plant: { name: 'Monstera', commonName: 'Vindusblad', latinName: 'Monstera deliciosa', lifespan: 'staude', status: 'aktiv', inGround: false, potDiameterCm: 24 },
    zones: [zone('a', { lightLevel: 'indirekte', humidity: 'lav', windowDirection: 'V' }), zone('b', { isOutdoor: true, isRainExposed: true, locationName: 'Balkong' })],
    currentZoneId: 'a',
    city: 'Bergen',
    today: '2026-10-29',
  });
  assert.match(p, /Monstera deliciosa/);
  assert.match(p, /S1 \(står her nå\): Stua › Sone a, inne, lys: indirekte, vindu mot V, luftfuktighet lav/);
  assert.match(p, /S2: Balkong › Sone b, ute, får regn/);
  assert.match(p, /Bergen.*oktober/s);
});

test('prompt: målt klima per sted, utelatt når det mangler', () => {
  const p = placementPrompt({
    plant: { name: 'Monstera', commonName: null, latinName: null, lifespan: null, status: 'aktiv', inGround: false, potDiameterCm: null },
    zones: [
      zone('a', { climate: { days: 30, tempAvg: 23.6, tempMin: 22.5, tempMax: 25.5, humidityAvg: 38, humidityMin: 33, humidityMax: 43 } }),
      zone('b', { locationName: 'Balkong', climate: null }),
    ],
    currentZoneId: null,
    city: null,
    today: '2026-10-29',
  });
  assert.match(p, /S1: Stua › Sone a, inne, målt siste 30 dager \(Netatmo\): 22,5–25,5 °C, snitt 23,6 °C; fuktighet 33–43 %, snitt 38 %/);
  assert.doesNotMatch(p.split('\n').find((l) => l.startsWith('- S2')) ?? '', /Målt|målt/);
});
