// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TaskType } from '../db/schema';
import { skipSuggestions, type SkipCandidate, type SkipEvent } from './skipCore';

const cand = (plantId: string, taskType: TaskType, noticeFrom: string | null = null): SkipCandidate => ({
  scheduleId: `s-${plantId}-${taskType}`,
  plantId,
  plantName: plantId,
  taskType,
  noticeFrom,
});
const ev = (plantId: string, type: string, outcome: SkipEvent['outcome'], occurredOn: string): SkipEvent => ({ plantId, type, outcome, occurredOn });
const skipped = (plantId: string, type: string, dates: string[]) => dates.map((d) => ev(plantId, type, 'hoppet-over', d));

test('skipSuggestions: tre overhopp på rad gir forslag, samlet per type', () => {
  const events = [
    ...skipped('Monstera', 'dusjing', ['2026-11-01', '2026-11-05', '2026-11-09']),
    ...skipped('Fredslilje', 'dusjing', ['2026-11-02', '2026-11-06', '2026-11-10']),
    ...skipped('Monstera', 'gjødsling', ['2026-10-01', '2026-10-15', '2026-11-01']),
  ];
  const r = skipSuggestions([cand('Monstera', 'dusjing'), cand('Fredslilje', 'dusjing'), cand('Monstera', 'gjødsling')], events);
  assert.deepEqual(
    r.map((g) => [g.taskType, g.plants.map((p) => p.plantName)]),
    [
      ['dusjing', ['Fredslilje', 'Monstera']],
      ['gjødsling', ['Monstera']],
    ],
  );
});

test('skipSuggestions: utført blant de siste, for få eller vanning gir ikke forslag', () => {
  const events = [
    ...skipped('A', 'dusjing', ['2026-11-01', '2026-11-09']),
    ev('A', 'dusjing', 'utført', '2026-11-05'),
    ...skipped('B', 'dusjing', ['2026-11-01', '2026-11-05']),
    ...skipped('C', 'vanning', ['2026-11-01', '2026-11-05', '2026-11-09']),
  ];
  assert.deepEqual(skipSuggestions([cand('A', 'dusjing'), cand('B', 'dusjing'), cand('C', 'vanning')], events), []);
  // Et gammelt utført teller ikke når de tre siste er hoppet over
  const old = [ev('A', 'dusjing', 'utført', '2026-10-01'), ...skipped('A', 'dusjing', ['2026-11-01', '2026-11-05', '2026-11-09'])];
  assert.equal(skipSuggestions([cand('A', 'dusjing')], old).length, 1);
});

test('skipSuggestions: «Behold planen» teller bare nye overhopp', () => {
  const events = skipped('A', 'dusjing', ['2026-11-01', '2026-11-05', '2026-11-09', '2026-11-13']);
  assert.deepEqual(skipSuggestions([cand('A', 'dusjing', '2026-11-05')], events), []);
  assert.equal(skipSuggestions([cand('A', 'dusjing', '2026-11-01')], events).length, 1);
});
