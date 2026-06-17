import { GrowthStage } from '@/lib/types';

export interface GeminiCarePlanResponse {
  wateringIntervalDays: number;
  wateringNotes: string;
  fertilizingIntervalDays: number;
  fertilizingRecommendedType: string;
  fertilizingDosageNote: string;
  repottingDates?: string[];
  hyppingDates?: string[];
  hardeningSchedule?: string;
  annualPlan?: { month: number; action: string; notes?: string }[];
  generalNotes: string;
  seasonalAdjustments?: {
    months: number[];
    wateringIntervalDays: number;
    fertilizingIntervalDays?: number;
  }[];
}

export interface GeminiPlantInfoResponse {
  latinName?: string;
  type: 'staude' | 'ettårig';
  suggestedStage: GrowthStage;
  notes?: string;
}

export interface GeminiIdentifyResponse extends GeminiPlantInfoResponse {
  name: string;
  suggestedPlacement?: string;
}

export function parseGeminiJSON<T>(text: string): T {
  // Extract JSON object between first { and last } to handle any surrounding text or fencing
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    return JSON.parse(text.slice(start, end + 1)) as T;
  }
  return JSON.parse(text.trim()) as T;
}
