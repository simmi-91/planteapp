// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cloudText, frameStats, lightCategory, luxFromExposure, luxFromLuma, roundLux, scalePosition, seasonField, typicalLux } from './light';

const frame = (r: number, g: number, b: number, n = 100) => Array.from({ length: n }, () => [r, g, b, 255]).flat();

test('frameStats: svart, hvit og middelgrå', () => {
  assert.deepEqual(frameStats(frame(0, 0, 0)), { luma: 0, linear: 0, clipped: 0 });
  const white = frameStats(frame(255, 255, 255));
  assert.ok(Math.abs(white.luma - 1) < 1e-9 && Math.abs(white.linear - 1) < 1e-9);
  assert.equal(white.clipped, 1);
  // sRGB 118 er omtrent 18 % lineært
  const grey = frameStats(frame(118, 118, 118));
  assert.ok(Math.abs(grey.linear - 0.18) < 0.005, String(grey.linear));
  assert.equal(frameStats([]).luma, 0);
});

test('frameStats: Rec. 709-vekter (grønt teller mest)', () => {
  const g = frameStats(frame(0, 255, 0)).luma;
  const r = frameStats(frame(255, 0, 0)).luma;
  const b = frameStats(frame(0, 0, 255)).luma;
  assert.ok(Math.abs(g - 0.7152) < 1e-9 && Math.abs(r - 0.2126) < 1e-9 && Math.abs(b - 0.0722) < 1e-9);
});

test('kategorier: grensene', () => {
  assert.equal(lightCategory(100), 'mørkt');
  assert.equal(lightCategory(499), 'mørkt');
  assert.equal(lightCategory(500), 'skygge');
  assert.equal(lightCategory(2_500), 'indirekte');
  assert.equal(lightCategory(9_999), 'indirekte');
  assert.equal(lightCategory(10_000), 'sol');
  assert.equal(lightCategory(80_000), 'sol');
});

test('luxFromExposure: rimelige tall for typiske eksponeringer', () => {
  // Mørkt rom: 1/30 s, ISO 800, middelgrått bilde
  const dark = luxFromExposure({ linear: 0.18, exposureTimeS: 1 / 30, iso: 800 })!;
  assert.equal(lightCategory(dark), 'mørkt');
  // Lyst vindu, overskyet: 1/2000 s, ISO 50
  assert.equal(lightCategory(luxFromExposure({ linear: 0.18, exposureTimeS: 1 / 2000, iso: 50 })!), 'indirekte');
  // Sol: 1/8000 s, ISO 50, lyst bilde
  assert.equal(lightCategory(luxFromExposure({ linear: 0.5, exposureTimeS: 1 / 8000, iso: 50 })!), 'sol');
  // Dobbelt så lang lukkertid ved samme bilde = halvparten så mye lys
  const a = luxFromExposure({ linear: 0.18, exposureTimeS: 0.01, iso: 100 })!;
  const b = luxFromExposure({ linear: 0.18, exposureTimeS: 0.02, iso: 100 })!;
  assert.ok(Math.abs(a / b - 2) < 1e-9);
  assert.equal(luxFromExposure({ linear: 0.18, exposureTimeS: 0, iso: 100 }), null);
});

test('luxFromLuma: øker med lysstyrken og treffer kategoriene', () => {
  assert.equal(lightCategory(luxFromLuma(0.05)), 'mørkt');
  assert.equal(lightCategory(luxFromLuma(0.25)), 'skygge');
  assert.equal(lightCategory(luxFromLuma(0.5)), 'indirekte');
  assert.equal(lightCategory(luxFromLuma(0.8)), 'sol');
  assert.ok(luxFromLuma(0.3) < luxFromLuma(0.31));
  assert.equal(Math.round(luxFromLuma(-1)), 50);
  assert.equal(Math.round(luxFromLuma(2)), 50_000);
});

test('skala og avrunding', () => {
  assert.equal(scalePosition(10), 0);
  assert.equal(scalePosition(500), 0.25);
  assert.equal(scalePosition(10_000), 0.75);
  assert.equal(scalePosition(1e6), 1);
  assert.equal(roundLux(1234), 1200);
  assert.equal(roundLux(87), 87);
  assert.equal(roundLux(25_678), 26_000);
  assert.equal(roundLux(0), 0);
});

test('sesong: april–september er sommer', () => {
  assert.equal(seasonField(4), 'luxSummer');
  assert.equal(seasonField(9), 'luxSummer');
  assert.equal(seasonField(10), 'luxWinter');
  assert.equal(seasonField(1), 'luxWinter');
});

test('typicalLux: median per sesong, april–september er sommer', () => {
  const r = [
    { lux: 3000, measuredAt: '2026-06-10T11:00:00Z' },
    { lux: 9000, measuredAt: '2026-07-10T11:00:00Z' },
    { lux: 5000, measuredAt: '2026-08-10T11:00:00Z' },
    { lux: 800, measuredAt: '2026-11-10T11:00:00Z' },
  ];
  assert.deepEqual(typicalLux(r, 'luxSummer'), { lux: 5000, count: 3 });
  assert.deepEqual(typicalLux(r, 'luxWinter'), { lux: 800, count: 1 });
  assert.equal(typicalLux([], 'luxSummer'), null);
  // Partall: snittet av de to i midten
  assert.equal(typicalLux(r.slice(0, 2), 'luxSummer')?.lux, 6000);
});

test('cloudText: grenser', () => {
  assert.equal(cloudText(0), 'klart');
  assert.equal(cloudText(50), 'delvis skyet');
  assert.equal(cloudText(100), 'overskyet');
  assert.equal(cloudText(null), null);
});
