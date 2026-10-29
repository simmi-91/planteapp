// Læring av vanningsintervallet (docs/planta-kartlegging.md 4.4). Rene funksjoner, testes i learning.test.ts.
// «Jorden var tørr» ved tidlig vanning → oftere (×0,9). «Fortsatt fuktig» ved utsett → sjeldnere (×1,08).

export const LEARN_MIN = 0.6;
export const LEARN_MAX = 1.6;
/** Vanning så mange dager før fristen eller mer spør «Var jorden tørr?» */
export const ASK_DRY_DAYS_EARLY = 2;

export type LearnAnswer = 'tørr' | 'ikke-tørr' | 'fuktig';

const STEP: Record<LearnAnswer, number> = { tørr: 0.9, 'ikke-tørr': 1, fuktig: 1.08 };

/** Ny læringsfaktor, avrundet til to desimaler (som kolonnen) og holdt mellom 0,6 og 1,6 */
export function nextLearnedFactor(current: number, answer: LearnAnswer) {
  const next = Math.round(current * STEP[answer] * 100) / 100;
  return Math.min(LEARN_MAX, Math.max(LEARN_MIN, next));
}

/** Decimal-kolonnen lagres som tekst med to desimaler */
export const factorText = (f: number) => f.toFixed(2);
