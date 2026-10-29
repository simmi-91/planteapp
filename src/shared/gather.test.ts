// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findGathers } from './gather';

const t = (id: string, taskType: string, due: string) => ({ scheduleId: id, taskType, due });
const today = '2026-10-29';

test('tre gjødslinger i vinduet samles til den seneste fristen', () => {
  const [g, ...rest] = findGathers([t('a', 'gjødsling', '2026-10-29'), t('b', 'gjødsling', '2026-10-30'), t('c', 'gjødsling', '2026-10-31')], today);
  assert.equal(rest.length, 0);
  assert.equal(g.target, '2026-10-31');
  assert.equal(g.count, 3);
  assert.deepEqual(g.scheduleIds, ['a', 'b']);
});

test('vanning samles aldri, og færre enn tre gir ingen forslag', () => {
  assert.deepEqual(findGathers([t('a', 'vanning', '2026-10-29'), t('b', 'vanning', '2026-10-30'), t('c', 'vanning', '2026-10-31')], today), []);
  assert.deepEqual(findGathers([t('a', 'dusjing', '2026-10-29'), t('b', 'dusjing', '2026-10-31')], today), []);
});

test('bare frister i dag … i dag+4 teller, etterslep og senere ikke', () => {
  const tasks = [t('a', 'dusjing', '2026-10-28'), t('b', 'dusjing', '2026-10-30'), t('c', 'dusjing', '2026-10-31'), t('d', 'dusjing', '2026-11-03')];
  assert.deepEqual(findGathers(tasks, today), []); // bare b og c er i vinduet
  const [g] = findGathers([...tasks, t('e', 'dusjing', '2026-11-02')], today);
  assert.equal(g.target, '2026-11-02');
  assert.equal(g.count, 3);
  assert.deepEqual(g.scheduleIds, ['b', 'c']);
});

test('måldagen er aldri mer enn 3 dager etter den tidligste fristen', () => {
  const [g] = findGathers([t('a', 'gjødsling', '2026-10-29'), t('b', 'gjødsling', '2026-10-30'), t('c', 'gjødsling', '2026-10-31'), t('d', 'gjødsling', '2026-11-02')], today);
  assert.equal(g.target, '2026-11-01');
  assert.deepEqual(g.scheduleIds, ['a', 'b', 'c']);
  assert.equal(g.count, 3); // d ligger etter måldagen og røres ikke
});

test('ingen forslag når alt allerede ligger på samme dag', () => {
  assert.deepEqual(findGathers([t('a', 'gjødsling', '2026-10-31'), t('b', 'gjødsling', '2026-10-31'), t('c', 'gjødsling', '2026-10-31')], today), []);
});

test('gjødsling og dusjing gir hvert sitt forslag', () => {
  const tasks = ['a', 'b', 'c'].flatMap((id, i) => [t(id, 'gjødsling', `2026-10-${29 + i}`), t(`${id}2`, 'dusjing', `2026-10-${30 + i}`)]);
  assert.deepEqual(findGathers(tasks, today).map((g) => g.taskType), ['gjødsling', 'dusjing']);
});
