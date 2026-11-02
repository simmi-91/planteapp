import type { schedules, tempAdjustments, TaskType } from '../db/schema';
import type { HeatInfo } from './heatCore';

// Ren intervallmatematikk for pleieplanen (uten database), brukt av due.ts. Testes i plan.test.ts.

export const ONE_OFF: TaskType[] = ['ompotting', 'hypping', 'beskjæring', 'vekk-opp'];

type Schedule = typeof schedules.$inferSelect;
type Adjustment = typeof tempAdjustments.$inferSelect;

export type Seasonal = { months: number[]; intervalDays: number }[] | null;

export function intervalFor(base: number, seasonal: Seasonal, month: number, factor: number) {
  const days = seasonal?.find((s) => s.months.includes(month))?.intervalDays ?? base;
  return Math.max(1, Math.round(days * factor));
}

/** Under dette (% relativ luftfuktighet, målt snitt) regnes inneluften som tørr og planter dusjes */
export const DRY_HUMIDITY = 45;

export type MistingBasis = 'ute' | 'sone' | 'målt' | 'kalender';
export type MistingDecision = { misting: boolean; basis: MistingBasis; reason: string };
export type MistingPlace = { isOutdoor: boolean | null; humidity: 'lav' | 'normal' | 'høy' | null; measuredHumidity?: number | null };
/** Stedet planen forklares for: fukt (dusjing) og hete (vanning) */
export type ExplainPlace = MistingPlace & { heat?: HeatInfo | null };

// Inneluften er tørr i fyringssesongen. Ute gir regn og dugg nok fukt.
const HEATING_MONTHS = [10, 11, 12, 1, 2, 3, 4];

/**
 * Skal dusjing vises nå? Rekkefølge: ute → aldri; sonens luftfuktighet satt for hånd gjelder;
 * ellers målt snitt (under DRY_HUMIDITY → dusjing); uten målinger → fyringssesongen (oktober–april).
 */
export function mistingDecision(place: MistingPlace, month: number): MistingDecision {
  if (place.isOutdoor) return { misting: false, basis: 'ute', reason: 'Ute: regn og dugg gir nok fukt' };
  if (place.humidity === 'høy') return { misting: false, basis: 'sone', reason: 'Sonen har høy luftfuktighet, ingen dusjing' };
  if (place.humidity === 'lav') return { misting: true, basis: 'sone', reason: 'Sonen har lav luftfuktighet' };
  const h = place.measuredHumidity;
  if (h != null) {
    return h < DRY_HUMIDITY
      ? { misting: true, basis: 'målt', reason: `Luften er tørr: ${h} % siste 14 dager` }
      : { misting: false, basis: 'målt', reason: `Fuktig nok (${h} %), ingen dusjing nå` };
  }
  return HEATING_MONTHS.includes(month)
    ? { misting: true, basis: 'kalender', reason: 'Fyringssesong (ingen målinger)' }
    : { misting: false, basis: 'kalender', reason: 'Utenfor fyringssesongen (ingen målinger), ingen dusjing nå' };
}

export type Season = 'vinter' | 'vår' | 'sommer' | 'høst';
const SEASON_OF_MONTH: Season[] = ['vinter', 'vinter', 'vår', 'vår', 'vår', 'sommer', 'sommer', 'sommer', 'høst', 'høst', 'høst', 'vinter'];

/** Årstiden flest av månedene hører til. Ved likt vinner årstiden vi er i nå, ellers den første. */
export function seasonOf(months: number[], currentMonth?: number) {
  const count = new Map<Season, number>();
  for (const m of months) count.set(SEASON_OF_MONTH[m - 1], (count.get(SEASON_OF_MONTH[m - 1]) ?? 0) + 1);
  const most = Math.max(...count.values());
  const now = currentMonth ? SEASON_OF_MONTH[currentMonth - 1] : undefined;
  if (now && count.get(now) === most) return now;
  return [...count].find(([, n]) => n === most)![0];
}

const percent = (factor: number) => Math.round((factor - 1) * 100);

export type PlanExplanation = {
  /** Grunnintervallet i planen */
  baseDays: number;
  /** Sesongintervallet som gjelder denne måneden */
  seasonal: { days: number; season: Season } | null;
  learnedFactor: number;
  /** −10 betyr 10 % kortere intervall */
  learnedPercent: number;
  adjustments: { reason: string; factor: number; percent: number; endsOn: string }[];
  /** En midlertidig justering med faktor 0 setter planen på pause */
  paused: boolean;
  /** Intervallet som brukes nå; samme tall som scheduleDue gir. Null ved pause. */
  resultDays: number | null;
  /** Bare for dusjing: hvorfor den vises eller ikke nå */
  misting?: MistingDecision;
  /** Bare for vanning: hetebølge eller varmere enn vanlig på stedet nå */
  heat?: { level: HeatInfo['level']; recent: number; normal: number; delta: number; percent: number };
};

/** Hvordan intervallet for en gjentakende plan er regnet ut. Null for engangsoppgaver. */
export function explainSchedule(s: Schedule, adjustments: Adjustment[], today: string, place?: ExplainPlace): PlanExplanation | null {
  if (ONE_OFF.includes(s.taskType) || !s.intervalDays) return null;
  const month = Number(today.slice(5, 7));
  const block = (s.seasonalIntervals as Seasonal)?.find((x) => x.months.includes(month));
  const temp = adjustments.filter((a) => a.plantId === s.plantId && a.taskType === s.taskType);
  const learned = Number(s.learnedFactor);
  const heat = s.taskType === 'vanning' ? (place?.heat ?? null) : null;
  const factor = temp.reduce((f, a) => f * Number(a.factor), learned) * (heat?.factor ?? 1);
  const paused = temp.some((a) => Number(a.factor) === 0);
  return {
    baseDays: s.intervalDays,
    seasonal: block ? { days: block.intervalDays, season: seasonOf(block.months, month) } : null,
    learnedFactor: learned,
    learnedPercent: percent(learned),
    adjustments: temp.map((a) => ({ reason: a.reason, factor: Number(a.factor), percent: percent(Number(a.factor)), endsOn: a.endsOn })),
    paused,
    resultDays: paused ? null : intervalFor(s.intervalDays, s.seasonalIntervals as Seasonal, month, factor || 1),
    ...(s.taskType === 'dusjing' && place ? { misting: mistingDecision(place, month) } : {}),
    ...(heat ? { heat: { level: heat.level, recent: heat.recent, normal: heat.normal, delta: heat.delta, percent: percent(heat.factor) } } : {}),
  };
}

