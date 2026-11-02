import { z } from 'zod';
import { climateLine, type ClimateSummary } from './climateCore';
import type { Seasonal } from './plan';

// AI-pleieplan (#12): prompt, zod-skjema for svaret og forskjellen mot nåværende plan.
// Rene funksjoner uten database og Gemini, så de kan testes (aiPlan.test.ts).
// Lagring og angre ligger i aiPlanStore.ts, Gemini-kallet i routes/plantAi.ts.

export const PLAN_TASKS = ['vanning', 'gjødsling', 'dusjing', 'ompotting'] as const;
export type PlanTask = (typeof PLAN_TASKS)[number];

// ── Svaret fra Gemini ───────────────────────────────────────────────

/** Heltall dager; Gemini svarer av og til med desimaler eller tekst */
const days = z.coerce
  .number()
  .transform((n) => Math.round(n))
  .pipe(z.number().int().min(1).max(365));
const reason = z.string().trim().max(500).catch('');
const month = z.coerce.number().int().min(1).max(12);

export const aiPlanSchema = z.object({
  wateringIntervalDays: days,
  wateringReason: reason,
  /** null = ikke gjødsle denne planten (gjødsling slås av) */
  fertilizingIntervalDays: days.nullable(),
  fertilizingReason: reason,
  misting: z.object({
    needed: z.boolean(),
    intervalDays: days.nullish(),
    reason,
  }),
  seasonalAdjustments: z
    .array(
      z.object({
        months: z.array(month).min(1).max(12),
        wateringIntervalDays: days,
        fertilizingIntervalDays: days.nullish(),
      }),
    )
    .max(12)
    .default([]),
  /** Et navn fra brukerens gjødselregister, eller null */
  recommendedFertilizerName: z.string().trim().max(160).nullish(),
  fertilizerDose: z.string().trim().max(500).nullish(),
  fertilizerReason: reason,
  repottingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .catch(null),
  repottingReason: reason,
  notes: z.string().trim().max(3000).default(''),
  annualPlan: z
    .array(z.object({ month, action: z.string().trim().min(1).max(300) }))
    .max(24)
    .default([]),
});
export type AiPlan = z.infer<typeof aiPlanSchema>;

/**
 * Rydder i et gyldig svar: gjødsel som ikke finnes i registeret fjernes, ompotting i fortiden fjernes,
 * og en måned brukes bare i den første sesongblokken den står i.
 */
export function cleanPlan(plan: AiPlan, fertilizerNames: string[], today: string): AiPlan {
  const known = fertilizerNames.find((n) => n.toLowerCase() === plan.recommendedFertilizerName?.toLowerCase());
  const seen = new Set<number>();
  const seasonal = plan.seasonalAdjustments
    .map((s) => {
      const months = [...new Set(s.months)].filter((m) => !seen.has(m));
      months.forEach((m) => seen.add(m));
      return { ...s, months };
    })
    .filter((s) => s.months.length);
  return {
    ...plan,
    recommendedFertilizerName: known ?? null,
    fertilizerDose: known ? (plan.fertilizerDose ?? null) : null,
    repottingDate: plan.repottingDate && plan.repottingDate > today ? plan.repottingDate : null,
    misting: plan.misting.needed ? { ...plan.misting, intervalDays: plan.misting.intervalDays ?? 7 } : { ...plan.misting, intervalDays: null },
    seasonalAdjustments: seasonal,
  };
}

// ── Forskjell mot nåværende plan ────────────────────────────────────

export type ScheduleState = {
  intervalDays: number | null;
  seasonalIntervals: Seasonal;
  enabled: boolean;
  dueOn: string | null;
  learnedFactor: string;
};
export type CurrentPlan = Partial<Record<PlanTask, ScheduleState>>;

const sameSeasonal = (a: Seasonal, b: Seasonal) => JSON.stringify(a?.length ? a : null) === JSON.stringify(b?.length ? b : null);

/** Samme plan (læringsfaktoren teller ikke) */
export function sameState(a: ScheduleState | undefined, b: ScheduleState | undefined) {
  if (!a || !b) return a === b;
  return a.enabled === b.enabled && a.intervalDays === b.intervalDays && a.dueOn === b.dueOn && sameSeasonal(a.seasonalIntervals, b.seasonalIntervals);
}

const seasonalFor = (plan: AiPlan, pick: (s: AiPlan['seasonalAdjustments'][number]) => number | null | undefined): Seasonal => {
  const list = plan.seasonalAdjustments.flatMap((s) => {
    const d = pick(s);
    return d ? [{ months: s.months, intervalDays: d }] : [];
  });
  return list.length ? list : null;
};

/** Gjødselintervall når planen sier «ikke gjødsle nå» */
export const REST_DAYS = 90;

/** Planen forslaget gir for én type, eller undefined hvis forslaget ikke endrer den */
export function targetState(task: PlanTask, current: ScheduleState | undefined, plan: AiPlan): ScheduleState | undefined {
  const base = current ?? { intervalDays: null, seasonalIntervals: null, enabled: false, dueOn: null, learnedFactor: '1.00' };
  let next: ScheduleState | undefined;
  switch (task) {
    case 'vanning':
      next = { ...base, enabled: true, intervalDays: plan.wateringIntervalDays, seasonalIntervals: seasonalFor(plan, (s) => s.wateringIntervalDays) };
      break;
    case 'gjødsling': {
      // null = ikke gjødsle (nå eller i perioden). Planen kan ikke være av i noen måneder, så hvile blir et langt intervall.
      const seasonal = seasonalFor(plan, (s) => (s.fertilizingIntervalDays === null ? REST_DAYS : s.fertilizingIntervalDays));
      const fertilizes = plan.fertilizingIntervalDays !== null || seasonal?.some((s) => s.intervalDays !== REST_DAYS);
      next = fertilizes
        ? { ...base, enabled: true, intervalDays: plan.fertilizingIntervalDays ?? REST_DAYS, seasonalIntervals: seasonal }
        : current && { ...base, enabled: false };
      break;
    }
    case 'dusjing':
      next = plan.misting.needed
        ? { ...base, enabled: true, intervalDays: plan.misting.intervalDays ?? 7, seasonalIntervals: null }
        : current && { ...base, enabled: false };
      break;
    case 'ompotting':
      next = plan.repottingDate ? { ...base, enabled: true, dueOn: plan.repottingDate } : undefined;
      break;
  }
  if (!next) return undefined;
  // Nytt intervall: læringen gjaldt det gamle, så den nullstilles
  const intervalChanged = next.intervalDays !== base.intervalDays || !sameSeasonal(next.seasonalIntervals, base.seasonalIntervals);
  if (intervalChanged && task !== 'ompotting') next.learnedFactor = '1.00';
  return next;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];

/** «nov–feb», «mai, jul» */
export function monthsText(months: number[]) {
  const set = new Set(months);
  if (set.size === 12) return 'hele året';
  // Start på en måned uten forgjenger, så perioder over nyttår holdes samlet
  const start = [...set].sort((a, b) => a - b).find((m) => !set.has(m === 1 ? 12 : m - 1)) ?? 1;
  const runs: number[][] = [];
  for (let i = 0; i < 12; i++) {
    const m = ((start - 1 + i) % 12) + 1;
    if (!set.has(m)) continue;
    const prev = m === 1 ? 12 : m - 1;
    if (runs.length && set.has(prev) && runs.at(-1)!.at(-1) === prev) runs.at(-1)!.push(m);
    else runs.push([m]);
  }
  return runs.map((r) => (r.length > 2 ? `${MONTHS[r[0] - 1]}–${MONTHS[r.at(-1)! - 1]}` : r.map((m) => MONTHS[m - 1]).join(', '))).join(', ');
}

const every = (d: number) => (d === 1 ? 'hver dag' : `hver ${d}. dag`);
const dateFmt = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function stateText(task: PlanTask, s: ScheduleState | undefined) {
  if (task === 'ompotting') return s?.enabled && s.dueOn ? dateFmt.format(new Date(`${s.dueOn}T12:00:00Z`)) : 'ingen dato';
  if (!s?.enabled || !s.intervalDays) return 'av';
  // Gjødselhvile vises som «hvile», ikke «hver 90. dag»
  const text = (d: number) => (task === 'gjødsling' && d === REST_DAYS ? 'hvile' : every(d));
  const seasonal = (s.seasonalIntervals ?? []).filter((x) => x.intervalDays !== s.intervalDays);
  const extra = seasonal.map((x) => `${monthsText(x.months)}: ${text(x.intervalDays)}`).join('; ');
  return extra ? `${text(s.intervalDays)} (${extra})` : text(s.intervalDays);
}

export type DiffItem = {
  part: PlanTask;
  from: string;
  to: string;
  changed: boolean;
  /** Læringsfaktoren nullstilles hvis delen tas i bruk */
  resetsLearning: boolean;
  reason: string;
};

const reasonFor = (task: PlanTask, plan: AiPlan) =>
  ({
    vanning: plan.wateringReason,
    gjødsling: plan.fertilizingReason,
    dusjing: plan.misting.reason,
    ompotting: plan.repottingReason,
  })[task];

/** Forskjellen per type mellom nåværende plan og forslaget. Typer forslaget ikke berører er utelatt. */
export function planDiff(current: CurrentPlan, plan: AiPlan): DiffItem[] {
  return PLAN_TASKS.flatMap((task) => {
    const from = current[task];
    const to = targetState(task, from, plan);
    if (!to) return [];
    return [
      {
        part: task,
        from: from ? stateText(task, from) : task === 'ompotting' ? 'ingen dato' : 'av',
        to: stateText(task, to),
        changed: !sameState(from, to),
        resetsLearning: !!from && from.learnedFactor !== to.learnedFactor && Number(from.learnedFactor) !== 1,
        reason: reasonFor(task, plan),
      },
    ];
  });
}

// ── Prompten ────────────────────────────────────────────────────────

export type PromptInput = {
  today: string;
  city: string | null;
  plant: {
    name: string;
    commonName?: string | null;
    latinName?: string | null;
    lifespan?: 'staude' | 'ettårig' | null;
    status?: 'aktiv' | 'dvale';
    notes?: string | null;
    soil?: string | null;
  };
  place: {
    locationName?: string | null;
    isOutdoor?: boolean | null;
    tempSummerAvg?: string | null;
    tempWinterAvg?: string | null;
    /** Målt klima siste 30 dager for stedet (Netatmo) */
    climate?: ClimateSummary | null;
    zoneName?: string | null;
    zoneDescription?: string | null;
    lightLevel?: string | null;
    windowDirection?: string | null;
    distanceToWindowCm?: number | null;
    luxSummer?: number | null;
    luxWinter?: number | null;
    humidity?: string | null;
    isRainExposed?: boolean | null;
    hasGrowLight?: boolean | null;
    growLightHours?: number | null;
    hasHeatMat?: boolean | null;
    nearHeatSource?: boolean | null;
  } | null;
  pot: {
    inGround: boolean;
    name?: string | null;
    material?: string | null;
    diameterCm?: number | null;
    sizeLiters?: string | null;
    hasDrainage?: boolean | null;
    sharedWith?: number;
  };
  schedules: { taskType: string; intervalDays: number | null; seasonalIntervals: Seasonal; enabled: boolean; dueOn: string | null; learnedFactor: number }[];
  adjustments: { taskType: string; factor: number; reason: string; endsOn: string }[];
  log: {
    care: Record<string, { done: number; skipped: number; last: string | null }>;
    soilDry: { yes: number; no: number };
    milestones: { date: string; type: string; note: string | null }[];
  } | null;
  fertilizers: {
    name: string;
    type: string;
    npk: string | null;
    role: string | null;
    releaseSpeed: string | null;
    minIntervalDays: number | null;
    dose: string | null;
    bestFor: string | null;
    avoidFor: string | null;
    warnings: string | null;
  }[];
  previous: unknown;
  /** Hvorfor planen lages nå, f.eks. «Flyttet 29. oktober» */
  trigger: string | null;
};

const yesNo = (b: boolean | null | undefined) => (b === null || b === undefined ? null : b ? 'ja' : 'nei');
const line = (label: string, v: unknown) => (v === null || v === undefined || v === '' ? null : `${label}: ${v}`);
const SEASON = ['vinter', 'vinter', 'vår', 'vår', 'vår', 'sommer', 'sommer', 'sommer', 'høst', 'høst', 'høst', 'vinter'];

/** Kortversjon av forrige plan (v1-planer er store) */
function previousText(prev: unknown) {
  if (!prev || typeof prev !== 'object') return null;
  const p = prev as Record<string, unknown>;
  const pick = Object.fromEntries(
    ['generatedAt', 'notes', 'generalNotes', 'wateringNotes', 'mistingNotes', 'recommendedFertilizerName', 'fertilizingRecommendedType', 'annualPlan']
      .filter((k) => p[k] !== undefined && p[k] !== null)
      .map((k) => [k, p[k]]),
  );
  const text = JSON.stringify(pick);
  return text.length > 2500 ? `${text.slice(0, 2500)} …` : text;
}

export const SYSTEM_PROMPT = `Du er en norsk hageekspert som lager pleieplaner for én plante om gangen, for en app.
Basér rådene på anerkjente hagebrukskilder (RHS, The Spruce og lignende) og på forholdene planten faktisk står i.
Svar alltid på norsk bokmål, kort og konkret. Svar KUN med JSON etter skjemaet du får.`;

export function buildPrompt(i: PromptInput) {
  const m = Number(i.today.slice(5, 7));
  const p = i.plant;
  const pl = i.place;
  const parts: (string | null)[] = [
    `Lag en pleieplan for denne planten.`,
    '',
    '## Planten',
    line('Navn', p.name),
    line('Vanlig navn', p.commonName !== p.name ? p.commonName : null),
    line('Latinsk navn', p.latinName),
    line('Levetid', p.lifespan === 'staude' ? 'staude (flerårig)' : p.lifespan),
    line('Status', p.status === 'dvale' ? 'i dvale / vinterhvile' : 'aktiv'),
    line('Eierens notater', p.notes?.slice(0, 1500)),
    '',
    '## Plassering',
    pl
      ? [
          line('Rom', pl.locationName),
          line('Ute eller inne', pl.isOutdoor === null || pl.isOutdoor === undefined ? null : pl.isOutdoor ? 'ute' : 'inne'),
          line('Temperatur sommer (snitt °C)', pl.tempSummerAvg),
          line('Temperatur vinter (snitt °C)', pl.tempWinterAvg),
          climateLine(pl.climate),
          line('Sone', pl.zoneName),
          line('Om sonen', pl.zoneDescription),
          line('Lys', pl.lightLevel),
          line('Vindu vender mot', pl.windowDirection),
          line('Avstand til vindu (cm)', pl.distanceToWindowCm),
          line('Lux sommer', pl.luxSummer),
          line('Lux vinter', pl.luxWinter),
          line('Luftfuktighet', pl.humidity),
          line('Regnutsatt', yesNo(pl.isRainExposed)),
          line('Vekstlys', pl.hasGrowLight ? `ja${pl.growLightHours ? `, ${pl.growLightHours} t/døgn` : ''}` : yesNo(pl.hasGrowLight)),
          line('Varmematte', yesNo(pl.hasHeatMat)),
          line('Nær varmekilde (ovn, radiator)', yesNo(pl.nearHeatSource)),
        ]
          .filter(Boolean)
          .join('\n')
      : 'Ukjent (ingen sone valgt).',
    '',
    '## Potte og jord',
    i.pot.inGround
      ? 'Står i bakken (ikke i potte).'
      : [
          line('Potte', i.pot.name),
          line('Materiale', i.pot.material),
          line('Diameter (cm)', i.pot.diameterCm),
          line('Volum (liter)', i.pot.sizeLiters),
          line('Drenering (hull i bunnen)', yesNo(i.pot.hasDrainage)),
          i.pot.sharedWith ? `Deler potte med ${i.pot.sharedWith} andre planter.` : null,
        ]
          .filter(Boolean)
          .join('\n') || 'Pottestørrelse ukjent.',
    line('Jord', p.soil),
    '',
    '## Tid og sted',
    `Dato i dag: ${i.today} (${SEASON[m - 1]})`,
    line('By', i.city),
  ];

  if (i.trigger) parts.push('', '## Hvorfor ny plan nå', i.trigger);

  if (i.schedules.length) {
    parts.push(
      '',
      '## Nåværende plan',
      ...i.schedules.map((s) => {
        const seasonal = s.seasonalIntervals?.length ? `, sesong: ${s.seasonalIntervals.map((x) => `${monthsText(x.months)} hver ${x.intervalDays}.`).join('; ')}` : '';
        const learn = s.learnedFactor !== 1 ? `, læringsfaktor ×${s.learnedFactor} (fra eierens svar om jorden var tørr)` : '';
        const what = s.intervalDays ? `hver ${s.intervalDays}. dag${seasonal}${learn}` : s.dueOn ? `dato ${s.dueOn}` : 'uten intervall';
        return `- ${s.taskType}: ${s.enabled ? what : 'av'}`;
      }),
    );
  }
  if (i.adjustments.length) {
    parts.push(
      '',
      '## Midlertidige justeringer (legges på automatisk, ikke ta dem med i intervallene)',
      ...i.adjustments.map((a) => `- ${a.taskType} ×${a.factor} til ${a.endsOn} (${a.reason})`),
    );
  }
  if (i.log) {
    const care = Object.entries(i.log.care).map(
      ([t, c]) => `- ${t}: ${c.done} ganger${c.skipped ? `, hoppet over ${c.skipped}` : ''}${c.last ? `, sist ${c.last}` : ''}`,
    );
    const dry = i.log.soilDry.yes + i.log.soilDry.no ? `Var jorden tørr ved tidlig vanning: ja ${i.log.soilDry.yes}, nei ${i.log.soilDry.no}` : null;
    parts.push(
      '',
      '## Logg siste 60 dager',
      ...(care.length ? care : ['Ingen stell logget.']),
      dry,
      ...i.log.milestones.map((e) => `- ${e.date}: ${e.type}${e.note ? ` («${e.note}»)` : ''}`),
    );
  }
  if (i.fertilizers.length) {
    parts.push(
      '',
      '## Eierens gjødsel (velg bare herfra)',
      ...i.fertilizers.map((f) =>
        [
          `- ${f.name} [${[f.type, f.role, f.releaseSpeed, f.npk && `NPK ${f.npk}`].filter(Boolean).join(', ')}]`,
          f.minIntervalDays && `  Minst ${f.minIntervalDays} dager mellom`,
          f.dose && `  Dose: ${f.dose}`,
          f.bestFor && `  Passer for: ${f.bestFor}`,
          f.avoidFor && `  Unngå for: ${f.avoidFor}`,
          f.warnings && `  Advarsel: ${f.warnings}`,
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    );
  } else {
    parts.push('', '## Eierens gjødsel', 'Ingen registrert. Sett recommendedFertilizerName til null.');
  }
  const prev = previousText(i.previous);
  if (prev) parts.push('', '## Forrige AI-plan (kan være utdatert)', prev);

  parts.push(
    '',
    '## Regler',
    '- Intervallene skal passe forholdene over (lys, potte, materiale, jord, ute/inne, sesong). Terrakotta, små potter, sol og varme tørker raskere; plast, store potter, lite lys og kulde tørker saktere.',
    '- Læringsfaktoren nullstilles når intervallet endres. Ta derfor med det eieren har lært (læringsfaktor og svar om tørr jord) i det nye intervallet.',
    '- seasonalAdjustments: perioder der intervallene avviker fra grunnintervallet (f.eks. vinterhvile med sjeldnere vanning og lang eller ingen gjødsling). Hver måned i bare én periode. Gi alltid fertilizingIntervalDays i hver periode: samme som grunnintervallet hvis det ikke endres, eller null når planten ikke skal gjødsles i perioden.',
    '- fertilizingIntervalDays: grunnintervallet for gjødsling, eller null hvis den ikke skal gjødsles nå (gi da intervall i periodene den skal gjødsles). null og ingen perioder med gjødsling betyr at den aldri skal gjødsles.',
    '- Dusjing (vann på bladene, misting): needed=true BARE hvis arten trenger fuktigere luft enn den får der den står, typisk tropiske arter med tynne blader inne i tørr luft. Ikke for sukkulenter, kaktus, planter med hårete blader, planter ute eller i sone med høy luftfuktighet. Appen viser dusjing uansett bare inne i fyringssesongen (oktober–april) eller når sonen har lav luftfuktighet. Gi alltid en kort begrunnelse.',
    '- recommendedFertilizerName: nøyaktig et navn fra eierens gjødselliste (helst en hovednæring), eller null. Respekter «Unngå for» og advarsler. fertilizerDose: dose og hvordan.',
    '- repottingDate: en dato frem i tid (YYYY-MM-DD) bare hvis ompotting bør planlegges, ellers null. Ettårige trenger det sjelden.',
    '- Konkrete instruksjoner i eierens notater (f.eks. et fast vanningsintervall) skal følges.',
    '- Hver begrunnelse (…Reason, misting.reason) er én kort setning om hvorfor, gjerne knyttet til forholdene (f.eks. «terrakotta og sørvindu tørker raskt»).',
    '- annualPlan: 4–8 korte punkter for året (måned 1–12), f.eks. når den bør vekkes, beskjæres, flyttes ut eller inn.',
    '- notes: 2–4 setninger med de viktigste rådene for denne planten der den står.',
    '',
    'JSON-skjema:',
    `{
  "wateringIntervalDays": <heltall>,
  "wateringReason": "<kort>",
  "fertilizingIntervalDays": <heltall eller null>,
  "fertilizingReason": "<kort>",
  "misting": { "needed": <true/false>, "intervalDays": <heltall eller null>, "reason": "<kort>" },
  "seasonalAdjustments": [{ "months": [<1-12>], "wateringIntervalDays": <heltall>, "fertilizingIntervalDays": <heltall eller null> }],
  "recommendedFertilizerName": "<navn fra listen eller null>",
  "fertilizerDose": "<dose eller null>",
  "fertilizerReason": "<kort>",
  "repottingDate": "<YYYY-MM-DD eller null>",
  "repottingReason": "<kort>",
  "notes": "<2–4 setninger>",
  "annualPlan": [{ "month": <1-12>, "action": "<kort>" }]
}`,
  );
  return parts.filter((x) => x !== null).join('\n');
}
