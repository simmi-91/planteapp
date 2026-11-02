// Kjør: pnpm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { aiPlanSchema, buildPrompt, cleanPlan, monthsText, planDiff, REST_DAYS, targetState, type CurrentPlan, type ScheduleState } from './aiPlan';

// Lagret svar fra Gemini (Flamingo, Anthurium andraeanum, oktober 2026)
const sample = JSON.parse(readFileSync(new URL('./fixtures/gemini-ai-plan.json', import.meta.url), 'utf8'));

const state = (over: Partial<ScheduleState> = {}): ScheduleState => ({
  intervalDays: 7,
  seasonalIntervals: null,
  enabled: true,
  dueOn: null,
  learnedFactor: '1.00',
  ...over,
});

test('lagret Gemini-svar passer skjemaet', () => {
  const plan = aiPlanSchema.parse(sample);
  assert.equal(plan.wateringIntervalDays, 9);
  assert.equal(plan.misting.needed, true);
  assert.equal(plan.annualPlan.length, 4);
});

test('skjemaet runder av tall og godtar manglende valgfrie felt', () => {
  const plan = aiPlanSchema.parse({
    wateringIntervalDays: '6.6',
    fertilizingIntervalDays: null,
    misting: { needed: false, reason: 'Sukkulent' },
  });
  assert.equal(plan.wateringIntervalDays, 7);
  assert.equal(plan.fertilizingIntervalDays, null);
  assert.deepEqual(plan.seasonalAdjustments, []);
  assert.equal(plan.wateringReason, '');
  assert.equal(plan.repottingDate, undefined);
});

test('skjemaet avviser ugyldige svar', () => {
  assert.equal(aiPlanSchema.safeParse({ ...sample, wateringIntervalDays: 0 }).success, false);
  assert.equal(aiPlanSchema.safeParse({ ...sample, wateringIntervalDays: 'ofte' }).success, false);
  assert.equal(aiPlanSchema.safeParse({ ...sample, misting: undefined }).success, false);
  assert.equal(aiPlanSchema.safeParse({ ...sample, seasonalAdjustments: [{ months: [13], wateringIntervalDays: 5 }] }).success, false);
  // Ugyldig dato blir null i stedet for å stoppe hele svaret
  assert.equal(aiPlanSchema.parse({ ...sample, repottingDate: 'til våren' }).repottingDate, null);
});

test('cleanPlan: ukjent gjødsel, ompotting i fortiden og doble måneder', () => {
  const plan = aiPlanSchema.parse({
    ...sample,
    recommendedFertilizerName: 'Superdupergjødsel',
    repottingDate: '2026-01-01',
    seasonalAdjustments: [
      { months: [11, 12, 1], wateringIntervalDays: 14 },
      { months: [1, 2], wateringIntervalDays: 10 },
    ],
  });
  const clean = cleanPlan(plan, ['Flytende plantegjødsel'], '2026-10-29');
  assert.equal(clean.recommendedFertilizerName, null);
  assert.equal(clean.fertilizerDose, null);
  assert.equal(clean.repottingDate, null);
  assert.deepEqual(
    clean.seasonalAdjustments.map((s) => s.months),
    [[11, 12, 1], [2]],
  );
  // Navnet matches uten store/små bokstaver
  assert.equal(cleanPlan({ ...plan, recommendedFertilizerName: 'flytende plantegjødsel' }, ['Flytende plantegjødsel'], '2026-10-29').recommendedFertilizerName, 'Flytende plantegjødsel');
});

test('planDiff mot nåværende plan', () => {
  const plan = cleanPlan(aiPlanSchema.parse(sample), ['Flytende plantegjødsel'], '2026-10-29');
  const current: CurrentPlan = {
    vanning: state({ intervalDays: 5, learnedFactor: '0.90' }),
    gjødsling: state({ intervalDays: 21, seasonalIntervals: [{ months: [11, 12, 1, 2], intervalDays: 21 }, { months: [5, 6, 7, 8], intervalDays: 14 }] }),
  };
  const diff = planDiff(current, plan);
  const by = Object.fromEntries(diff.map((d) => [d.part, d]));

  assert.equal(by.vanning.changed, true);
  assert.equal(by.vanning.from, 'hver 5. dag');
  assert.equal(by.vanning.to, 'hver 9. dag (nov–feb: hver 14. dag; mai–aug: hver 7. dag)');
  assert.equal(by.vanning.resetsLearning, true);
  // Sesong med gjødsling null er hvile
  assert.equal(by.gjødsling.changed, true);
  assert.equal(by.gjødsling.to, 'hver 21. dag (nov–feb: hvile; mai–aug: hver 14. dag)');
  // Dusjing finnes ikke ennå: forslaget slår den på
  assert.equal(by.dusjing.from, 'av');
  assert.equal(by.dusjing.to, 'hver 2. dag');
  assert.equal(by.ompotting.to, '15. april 2027');
  assert.match(by.dusjing.reason, /luftfuktighet/);
});

test('gjødsling null = ikke nå: hvile utenom periodene med gjødsling', () => {
  const plan = aiPlanSchema.parse({
    ...sample,
    fertilizingIntervalDays: null,
    seasonalAdjustments: [
      { months: [5, 6, 7, 8], wateringIntervalDays: 21, fertilizingIntervalDays: 42 },
      { months: [11, 12, 1, 2], wateringIntervalDays: 45, fertilizingIntervalDays: null },
    ],
  });
  const to = targetState('gjødsling', state({ intervalDays: 42 }), plan)!;
  assert.equal(to.enabled, true);
  assert.equal(to.intervalDays, REST_DAYS);
  assert.deepEqual(to.seasonalIntervals, [
    { months: [5, 6, 7, 8], intervalDays: 42 },
    { months: [11, 12, 1, 2], intervalDays: REST_DAYS },
  ]);
  assert.equal(planDiff({ gjødsling: state({ intervalDays: 42 }) }, plan).find((d) => d.part === 'gjødsling')!.to, 'hvile (mai–aug: hver 42. dag)');
  // Ingen perioder med gjødsling: slås av
  const never = aiPlanSchema.parse({ ...sample, fertilizingIntervalDays: null, seasonalAdjustments: [] });
  assert.equal(targetState('gjødsling', state({ intervalDays: 42 }), never)!.enabled, false);
});

test('targetState: av, uendret og læring', () => {
  const plan = aiPlanSchema.parse({ ...sample, fertilizingIntervalDays: null, seasonalAdjustments: [], misting: { needed: false, reason: 'Ikke nødvendig' }, repottingDate: null });
  // Ingen gjødsling: slås av, men intervallet beholdes
  assert.deepEqual(targetState('gjødsling', state({ intervalDays: 21 }), plan), state({ intervalDays: 21, enabled: false }));
  // Ingen plan fra før og ingen dusjing: ingenting å endre
  assert.equal(targetState('dusjing', undefined, plan), undefined);
  assert.equal(targetState('ompotting', state({ intervalDays: null, dueOn: '2027-03-01' }), plan), undefined);
  // Samme vanning: læringen beholdes
  const same = state({ intervalDays: 9, learnedFactor: '1.20', seasonalIntervals: plan.seasonalAdjustments.map((s) => ({ months: s.months, intervalDays: s.wateringIntervalDays })) });
  const to = targetState('vanning', same, plan)!;
  assert.equal(to.learnedFactor, '1.20');
  assert.equal(planDiff({ vanning: same }, plan).find((d) => d.part === 'vanning')!.changed, false);
});

test('monthsText', () => {
  assert.equal(monthsText([11, 12, 1, 2]), 'nov–feb');
  assert.equal(monthsText([5, 6, 7, 8]), 'mai–aug');
  assert.equal(monthsText([5, 7]), 'mai, jul');
  assert.equal(monthsText([12, 1]), 'des, jan');
  assert.equal(monthsText([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 'hele året');
});

test('prompten tar med forholdene og gjødselregisteret', () => {
  const prompt = buildPrompt({
    today: '2026-10-29',
    city: 'Oslo',
    plant: { name: 'Flamingo', latinName: 'Anthurium andraeanum', lifespan: 'staude', status: 'aktiv' },
    place: { locationName: 'Stue', isOutdoor: false, zoneName: 'Ved TV', lightLevel: 'indirekte', humidity: 'lav', nearHeatSource: true },
    pot: { inGround: false, material: 'terrakotta', diameterCm: 14, hasDrainage: true },
    schedules: [{ taskType: 'vanning', intervalDays: 7, seasonalIntervals: null, enabled: true, dueOn: null, learnedFactor: 0.9 }],
    adjustments: [],
    log: { care: { vanning: { done: 6, skipped: 1, last: '2026-10-25' } }, soilDry: { yes: 2, no: 0 }, milestones: [{ date: '2026-10-01', type: 'flyttet', note: null }] },
    fertilizers: [{ name: 'Flytende plantegjødsel', type: 'flytende', npk: '7-1-5', role: 'hovednæring', releaseSpeed: 'rask', minIntervalDays: 14, dose: null, bestFor: null, avoidFor: null, warnings: null }],
    previous: null,
    trigger: null,
  });
  assert.ok(!prompt.includes('Målt siste'), 'uten målinger utelates linjen');
  const withClimate = buildPrompt({
    today: '2026-10-29',
    city: 'Oslo',
    plant: { name: 'Flamingo' },
    place: { locationName: 'Stue', climate: { days: 30, tempAvg: 23.6, tempMin: 22.5, tempMax: 25.5, humidityAvg: 38, humidityMin: 33, humidityMax: 43 } },
    pot: { inGround: false },
    schedules: [],
    adjustments: [],
    log: null,
    fertilizers: [],
    previous: null,
    trigger: null,
  });
  assert.match(withClimate, /Målt siste 30 dager \(Netatmo\): 22,5–25,5 °C, snitt 23,6 °C; fuktighet 33–43 %, snitt 38 %/);
  for (const s of ['Anthurium andraeanum', 'Materiale: terrakotta', 'Luftfuktighet: lav', 'læringsfaktor ×0.9', 'vanning: 6 ganger, hoppet over 1', 'Flytende plantegjødsel [flytende, hovednæring', 'høst', 'By: Oslo']) {
    assert.ok(prompt.includes(s), s);
  }
});
