export interface GeminiCarePlanResponse {
  wateringIntervalDays: number;
  wateringNotes: string;
  fertilizingIntervalDays: number;
  fertilizingRecommendedType: string;
  fertilizingDosageNote: string;
  repottingDates?: string[];
  repottingNotes?: string;
  hyppingDates?: string[];
  hyppingNotes?: string;
  pruningDates?: string[];
  pruningNotes?: string;
  mistingIntervalDays?: number;
  mistingNotes?: string;
  hardeningSchedule?: string;
  annualPlan?: { month: number; action: string; notes?: string }[];
  generalNotes: string;
  seasonalAdjustments?: {
    months: number[];
    wateringIntervalDays: number;
    fertilizingIntervalDays?: number;
  }[];
}

export interface PlantAlternative {
  name: string;
  latinName?: string;
  type: 'staude' | 'ettårig';
}

export interface GeminiPlantInfoResponse {
  latinName?: string;
  type: 'staude' | 'ettårig';
  suggestedStage?: string;
  notes?: string;
  alternatives?: PlantAlternative[];
}

export interface GeminiIdentifyResponse extends GeminiPlantInfoResponse {
  name: string;
  suggestedPlacement?: string;
}

export interface GeminiDiagnoseResponse {
  plantGuess: string;
  healthy: boolean;
  summary?: string;
  diagnosis?: string;
  cause?: string;
  treatment?: string[];
  prevention?: string;
  severity?: 'mild' | 'moderat' | 'alvorlig';
}

export interface PlantRecommendation {
  name: string;
  latinName?: string;
  type: 'staude' | 'ettårig';
  why: string;
}

export interface ZoneRecommendationsResponse {
  recommendations: PlantRecommendation[];
  notes?: string;
}

export interface PlantPlacement {
  locationName: string;
  zoneName: string;
  fit: 'god' | 'ok' | 'dårlig';
  reason: string;
}

export interface PlantPlacementResponse {
  placements: PlantPlacement[];
  notes?: string;
}

export interface DailySummaryResponse {
  byLocation: Record<string, string>;
  indoor: string | null;
  outdoor: string | null;
  upcoming: string | null;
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
