import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './api';

// AI-pleieplan. Server: routes/plantAi.ts, typer fra src/server/lib/aiPlan.ts.

export type PlanTask = 'vanning' | 'gjødsling' | 'dusjing' | 'ompotting';

export type AiPlan = {
  wateringIntervalDays: number;
  wateringReason: string;
  fertilizingIntervalDays: number | null;
  fertilizingReason: string;
  misting: { needed: boolean; intervalDays?: number | null; reason: string };
  seasonalAdjustments: { months: number[]; wateringIntervalDays: number; fertilizingIntervalDays?: number | null }[];
  recommendedFertilizerName?: string | null;
  fertilizerDose?: string | null;
  fertilizerReason: string;
  repottingDate?: string | null;
  repottingReason: string;
  notes: string;
  annualPlan: { month: number; action: string }[];
};

export type DiffItem = { part: PlanTask; from: string; to: string; changed: boolean; resetsLearning: boolean; reason: string };

export type DraftInput = {
  name: string;
  commonName?: string | null;
  latinName?: string | null;
  lifespan?: 'staude' | 'ettårig' | null;
  zoneId?: string | null;
  potId?: string | null;
  inGround: boolean;
  potDiameterCm?: number | null;
  potMaterial?: string | null;
  hasDrainage?: boolean | null;
  soil?: string | null;
  notes?: string | null;
};

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const generateAiPlan = (plantId: string, reason?: string) =>
  api<{ proposal: AiPlan; diff: DiffItem[] }>(`/plants/${encodeURIComponent(plantId)}/ai-plan`, post(reason ? { reason } : {}));

export const draftAiPlan = (input: DraftInput) => api<{ proposal: AiPlan }>('/plants/ai-plan/draft', post(input));

export function useApplyAiPlan(plantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { proposal: AiPlan; parts: PlanTask[] }) =>
      api<{ eventId: string; changed: PlanTask[] }>(`/plants/${encodeURIComponent(plantId)}/ai-plan/apply`, post(vars)),
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ['plants'] }), qc.invalidateQueries({ queryKey: ['tasks'] })]),
  });
}

/** Feilmelding fra AI-endepunktene som tekst til brukeren */
export function aiErrorText(err: unknown) {
  if (err instanceof ApiError) {
    try {
      const body = JSON.parse(err.message) as { error?: unknown };
      if (typeof body.error === 'string') return body.error;
    } catch {
      /* ikke JSON */
    }
    if (err.status === 429) return 'AI-kvoten er brukt opp for nå. Prøv igjen senere.';
  }
  return 'Fikk ikke svar fra AI. Sjekk nettet og prøv igjen.';
}

const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
export const monthName = (m: number) => MONTHS[m - 1] ?? String(m);
