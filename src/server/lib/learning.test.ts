// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { factorText, LEARN_MAX, LEARN_MIN, nextLearnedFactor } from './learning';

test('tørr jord gir kortere intervall, fuktig jord lengre', () => {
  assert.equal(nextLearnedFactor(1, 'tørr'), 0.9);
  assert.equal(nextLearnedFactor(0.9, 'tørr'), 0.81);
  assert.equal(nextLearnedFactor(1, 'fuktig'), 1.08);
  assert.equal(nextLearnedFactor(1.08, 'fuktig'), 1.17);
  assert.equal(nextLearnedFactor(1.2, 'ikke-tørr'), 1.2);
});

test('faktoren holdes mellom 0,6 og 1,6', () => {
  let f = 1;
  for (let i = 0; i < 30; i++) f = nextLearnedFactor(f, 'tørr');
  assert.equal(f, LEARN_MIN);
  for (let i = 0; i < 30; i++) f = nextLearnedFactor(f, 'fuktig');
  assert.equal(f, LEARN_MAX);
  assert.equal(nextLearnedFactor(0.62, 'tørr'), 0.6);
  assert.equal(nextLearnedFactor(1.55, 'fuktig'), 1.6);
  // Fra grensen kommer man tilbake igjen
  assert.equal(nextLearnedFactor(0.6, 'fuktig'), 0.65);
});

test('decimal-kolonnen får to desimaler', () => {
  assert.equal(factorText(0.9), '0.90');
  assert.equal(factorText(1), '1.00');
});
