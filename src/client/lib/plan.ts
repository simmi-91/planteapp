import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { TaskType } from './tasks';

// Forklaring av pleieplanen og læring («Var jorden tørr?»). Server: routes/plantPlan.ts og POST /tasks/learn.

export type PlanExplanation = {
  baseDays: number;
  seasonal: { days: number; season: 'vinter' | 'vår' | 'sommer' | 'høst' } | null;
  learnedFactor: number;
  learnedPercent: number;
  adjustments: { reason: string; factor: number; percent: number; endsOn: string }[];
  paused: boolean;
  resultDays: number | null;
  /** Bare for dusjing: hvorfor den vises eller ikke nå */
  misting?: { misting: boolean; basis: 'ute' | 'sone' | 'målt' | 'kalender'; reason: string };
  /** Bare for vanning: hetebølge eller varmere enn vanlig der planten står */
  heat?: { level: 'varmt' | 'hetebølge'; recent: number; normal: number; delta: number; percent: number };
};

export type PlanItem = { scheduleId: string; taskType: TaskType; customLabel: string; enabled: boolean; explanation: PlanExplanation };

export const usePlantPlan = (plantId: string) =>
  useQuery({
    queryKey: ['plants', plantId, 'plan'],
    queryFn: () => api<{ today: string; plan: PlanItem[] }>(`/plants/${encodeURIComponent(plantId)}/plan`),
  });

export function useResetLearning(plantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scheduleId: string) =>
      api(`/plants/${encodeURIComponent(plantId)}/schedules/${encodeURIComponent(scheduleId)}/reset-learning`, { method: 'POST' }),
    // Planen, plantesiden og fristene på I dag endres
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ['plants', plantId] }), qc.invalidateQueries({ queryKey: ['tasks'] })]),
  });
}

export type LearnAnswer = 'tørr' | 'ikke-tørr' | 'fuktig';

/** Sender svaret som egen oppdatering etter at fullføring/utsett allerede er lagret */
export const sendLearnAnswer = (vars: { scheduleId: string; eventId?: string; answer: LearnAnswer }) =>
  api<{ learnedFactor: number; previous: number }>('/tasks/learn', { method: 'POST', body: JSON.stringify(vars) });

const every = (days: number) => (days === 1 ? 'hver dag' : `hver ${days}. dag`);
const signed = (p: number) => `${p > 0 ? '+' : '−'}${Math.abs(p)} %`;
const deg = (n: number) => `${n.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} °C`;

/** «Hver 9. dag: vinter (hver 14.), læring −10 %, midlertidig: ompottet» */
export function describePlan(e: PlanExplanation) {
  const parts: string[] = [];
  if (e.seasonal && e.seasonal.days !== e.baseDays) {
    parts.push(`${e.seasonal.season} (${e.seasonal.days === 1 ? 'hver dag' : `hver ${e.seasonal.days}.`})`);
  }
  if (e.learnedPercent) parts.push(`læring ${signed(e.learnedPercent)}`);
  if (e.heat) {
    const what = e.heat.level === 'hetebølge' ? 'hetebølge' : 'varmere enn vanlig';
    parts.push(`${what} (${deg(e.heat.recent)} siste 3 dager, normalt ${deg(e.heat.normal)}, ${signed(e.heat.percent)})`);
  }
  for (const a of e.adjustments) {
    if (a.factor === 0) continue;
    parts.push(`midlertidig: ${a.reason}${a.percent ? ` (${signed(a.percent)})` : ''}`);
  }
  if (e.paused) {
    const reason = e.adjustments.find((a) => a.factor === 0)?.reason;
    return `På pause${reason ? `: ${reason}` : ''}`;
  }
  const head = every(e.resultDays ?? e.baseDays);
  if (e.misting) parts.unshift(e.misting.reason.charAt(0).toLowerCase() + e.misting.reason.slice(1));
  const text = parts.length ? `${head}: ${parts.join(', ')}` : head;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
