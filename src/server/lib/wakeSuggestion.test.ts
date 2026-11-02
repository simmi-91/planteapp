// Kjør: pnpm test
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  cacheReply,
  cachedReply,
  clearWakeCache,
  nextOccurrence,
  resolveWakeSuggestion,
  ruleSuggestion,
  validWakeDate,
  wakePrompt,
  wakeSchema,
} from './wakeSuggestion';

const plain = { name: 'Fikus', commonName: null, latinName: null };
const bulb = { name: 'Påskelilje', commonName: null, latinName: 'Narcissus pseudonarcissus' };

beforeEach(() => clearWakeCache());

test('regel: løk ute 1. mars, ellers ute 1. april, inne 1. mars', () => {
  assert.equal(ruleSuggestion({ ...bulb, outdoor: true }, '2026-11-02').date, '2027-03-01');
  assert.equal(ruleSuggestion({ ...plain, outdoor: true }, '2026-11-02').date, '2027-04-01');
  assert.equal(ruleSuggestion({ ...plain, outdoor: false }, '2026-11-02').date, '2027-03-01');
  assert.equal(ruleSuggestion({ name: 'Tulipan', commonName: null, latinName: null, outdoor: true }, '2026-11-02').date, '2027-03-01');
});

test('regel: neste forekomst rundt årsskiftet', () => {
  assert.equal(nextOccurrence(3, 1, '2026-12-31'), '2027-03-01');
  assert.equal(nextOccurrence(3, 1, '2027-01-01'), '2027-03-01');
  assert.equal(nextOccurrence(3, 1, '2027-03-01'), '2028-03-01');
  assert.equal(nextOccurrence(4, 1, '2027-03-31'), '2027-04-01');
  assert.equal(ruleSuggestion({ ...plain, outdoor: true }, '2027-04-01').date, '2028-04-01');
});

test('datovalidering: fortid, i dag, for langt fram, ugyldig', () => {
  const today = '2026-11-02';
  assert.equal(validWakeDate('2027-03-01', today), true);
  assert.equal(validWakeDate('2026-11-02', today), false);
  assert.equal(validWakeDate('2026-10-01', today), false);
  assert.equal(validWakeDate('2028-01-03', today), false);
  assert.equal(validWakeDate('2028-01-02', today), true);
  assert.equal(validWakeDate('2027-02-30', today), false);
  assert.equal(validWakeDate('i morgen', today), false);
});

test('zod: lagret eksempelsvar og normalisering', () => {
  const r = wakeSchema.parse({
    date: '2027-03-15',
    reason: 'Påskeliljer begynner å vokse når frosten slipper.',
    signs: 'Grønne skudd i jorda.',
    confidence: 'Høy',
  });
  assert.equal(r.date, '2027-03-15');
  assert.equal(r.signs, 'Grønne skudd i jorda.');
  assert.equal(wakeSchema.parse({ date: '2027-03-15', reason: 'x', signs: '  ', confidence: 'kanskje' }).signs, null);
  assert.throws(() => wakeSchema.parse({ date: '15. mars', reason: 'x' }));
  assert.throws(() => wakeSchema.parse({ date: '2027-03-15', reason: '' }));
});

test('kilder: årsplan først, uten at AI kalles', async () => {
  let called = false;
  const aiPlan = { annualPlan: [{ month: 4, action: 'Vekk planten og start vanning igjen' }] };
  const askAi = async () => {
    called = true;
    return null;
  };
  const r = await resolveWakeSuggestion({ aiPlan, plant: { ...plain, outdoor: false }, today: '2026-11-02', askAi });
  assert.deepEqual([r.date, r.source, r.reason], ['2027-04-01', 'årsplan', 'Vekk planten og start vanning igjen']);
  assert.equal(called, false);
});

test('kilder: kort årsplanhandling får ramme', async () => {
  const aiPlan = { annualPlan: [{ month: 2, action: 'Vekk opp' }] };
  const r = await resolveWakeSuggestion({ aiPlan, plant: { ...plain, outdoor: false }, today: '2026-11-02', askAi: null });
  assert.deepEqual([r.date, r.reason], ['2027-02-01', 'Årsplanen har «Vekk opp» i februar.']);
});

test('kilder: AI når planen mangler, ellers regel ved feil, fortid eller for langt fram', async () => {
  const today = '2026-11-02';
  const p = { ...plain, outdoor: true };
  const ok = { date: '2027-03-20', reason: 'Etter frosten.', signs: 'Skudd', confidence: 'høy' as const };
  const ai = await resolveWakeSuggestion({ aiPlan: null, plant: p, today, askAi: async () => ok });
  assert.deepEqual([ai.date, ai.source, ai.signs], ['2027-03-20', 'ai', 'Skudd']);
  const failing = async () => {
    throw new Error('feil');
  };
  for (const askAi of [failing, async () => ({ ...ok, date: '2026-01-01' }), async () => ({ ...ok, date: '2029-01-01' }), async () => null, null]) {
    const r = await resolveWakeSuggestion({ aiPlan: {}, plant: p, today, askAi });
    assert.deepEqual([r.date, r.source], ['2027-04-01', 'regel']);
  }
});

test('buffer: 24 timer per plante', () => {
  const reply = { date: '2027-03-01', reason: 'x', signs: null, confidence: null };
  cacheReply('p1', reply, 1000);
  assert.equal(cachedReply('p1', 1000 + 23 * 3600_000), reply);
  assert.equal(cachedReply('p1', 1000 + 25 * 3600_000), null);
  assert.equal(cachedReply('p2', 1000), null);
});

test('prompt: art, sted, klima og dato', () => {
  const text = wakePrompt({
    plant: { ...bulb, lifespan: 'staude', status: 'dvale', notes: null, outdoor: true, zoneName: 'Bed', locationName: 'Hagen', commonName: 'Påskelilje' },
    city: 'Trondheim',
    today: '2026-11-02',
    climate: { days: 30, tempAvg: 3, tempMin: -2, tempMax: 8, humidityAvg: null, humidityMin: null, humidityMax: null },
    coldest: -14.5,
  });
  for (const part of ['Trondheim', '2026-11-02', 'Narcissus', 'ute', 'Hagen', '-14,5', 'Målt siste 30 dager']) assert.ok(text.includes(part), part);
});
