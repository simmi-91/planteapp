// Forslag om å slå av planer som alltid hoppes over. Ren logikk uten db, testes i skipCore.test.ts.
// Vanning er unntatt: der tar læringen og regnforslaget seg av det. Egne oppgaver er unntatt fordi
// stellet logges som «egen» uten navn, så flere egne oppgaver på samme plante kan ikke skilles.

import type { TaskType } from '../db/schema';

export const SKIP = {
  /** Så mange overhopp på rad, uten noe utført imellom */
  streak: 3,
  types: ['gjødsling', 'dusjing', 'sprøyting', 'rotering', 'rengjøring', 'beskjæring'] as TaskType[],
} as const;

export type SkipCandidate = {
  scheduleId: string;
  plantId: string;
  plantName: string;
  taskType: TaskType;
  /** Bare overhopp etter denne datoen teller («Behold planen») */
  noticeFrom: string | null;
};
export type SkipEvent = { plantId: string; type: string; outcome: 'utført' | 'hoppet-over'; occurredOn: string };
export type SkipPlant = { scheduleId: string; plantId: string; plantName: string };
export type SkipSuggestion = { taskType: TaskType; plants: SkipPlant[] };

/** Planer der de siste stellene alle er hoppet over, samlet per type */
export function skipSuggestions(candidates: SkipCandidate[], events: SkipEvent[]): SkipSuggestion[] {
  const byKey = new Map<string, SkipEvent[]>();
  for (const e of events) {
    const k = `${e.plantId}:${e.type}`;
    byKey.set(k, [...(byKey.get(k) ?? []), e]);
  }
  const groups = new Map<TaskType, SkipSuggestion>();
  for (const c of candidates) {
    if (!SKIP.types.includes(c.taskType)) continue;
    const recent = (byKey.get(`${c.plantId}:${c.taskType}`) ?? [])
      .filter((e) => !c.noticeFrom || e.occurredOn > c.noticeFrom)
      .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
      .slice(0, SKIP.streak);
    if (recent.length < SKIP.streak || recent.some((e) => e.outcome !== 'hoppet-over')) continue;
    const g = groups.get(c.taskType) ?? { taskType: c.taskType, plants: [] };
    g.plants.push({ scheduleId: c.scheduleId, plantId: c.plantId, plantName: c.plantName });
    groups.set(c.taskType, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, plants: g.plants.sort((a, b) => a.plantName.localeCompare(b.plantName, 'nb')) }))
    .sort((a, b) => b.plants.length - a.plants.length);
}
