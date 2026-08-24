export type PlantStatus = 'aktiv' | 'dvale';

export type PlantLifecycleEventType = string;

export const LIFECYCLE_EVENT_LABELS: Record<string, string> = {
  'sådd-inne': 'Sådd inne',
  'direktesådd-ute': 'Direktesådd ute',
  kjøpt: 'Kjøpt',
  'plantet-ut': 'Plantet ut',
  ompottet: 'Ompottet',
  høstet: 'Høstet',
  diagnostisert: 'Diagnostisert',
  friskmeldt: 'Friskmeldt',
};

export interface PlantLifecycleEvent {
  type: string;
  date: string;
  datePrecision: 'day' | 'month';
  notes?: string;
}

export type LightCondition = 'full-sol' | 'halvskygge' | 'skygge';
export type FertilizerType = 'granulat' | 'flytende' | 'annet';
export type Composition = 'organisk' | 'mineralsk' | 'hjemmelaget';
export type ReleaseSpeed = 'rask' | 'langsom' | 'svært langsom';
export type Role = 'hovednæring' | 'biostimulant' | 'jordforbedrer' | 'supplement' | 'kalsiumkilde';
export type TaskType = 'vanning' | 'gjødsling' | 'ompotting' | 'hypping' | 'sprøyting' | 'beskjæring' | 'vekk-opp';

export interface Zone {
  id: string;
  name: string;
  isRainExposed: boolean;
  lightCondition: LightCondition;
  hasGrowLight: boolean;
  hasHeatMat: boolean;
  description?: string;
  windowDirection?: 'N' | 'NØ' | 'Ø' | 'SØ' | 'S' | 'SV' | 'V' | 'NV';
  distanceToWindowM?: number;
  luxSummer?: number;
  luxWinter?: number;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  isOutdoor: boolean;
  zones: Zone[];
  netatmoModuleId?: string;
  tempSummerAvg?: number;
  tempWinterAvg?: number;
}

export interface Pot {
  id: string;
  name: string;
  sizeLiters: number;
  locationId: string;
  zoneId: string;
  onVacation?: boolean;
}

export interface Fertilizer {
  id: string;
  name: string;
  type: FertilizerType;
  composition: Composition;
  npkRatio?: string;
  role: Role;
  releaseSpeed: ReleaseSpeed;
  frequency: string;
  minIntervalWeeks: number;
  dose: string;
  application: string;
  bestFor: string[];
  avoidFor: string[];
  warnings: string[];
  quantityNote?: string;
  active: boolean;
}

export interface AnnualPlanEntry {
  month: number;
  action: string;
  notes?: string;
}

export interface SeasonalAdjustment {
  months: number[];
  wateringIntervalDays: number;
  fertilizingIntervalDays?: number;
}

export interface GeminiPlan {
  generatedAt: string;
  generatedAtStage?: string;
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
  annualPlan?: AnnualPlanEntry[];
  generalNotes: string;
  seasonalAdjustments?: SeasonalAdjustment[];
}

export interface PhotoEntry {
  photo: string;
  date: string;
  stage?: string;
}

export interface Plant {
  id: string;
  name: string;
  commonName?: string;
  latinName?: string;
  type: 'staude' | 'ettårig';
  status: PlantStatus;
  locationId: string;
  zoneId: string;
  potId?: string;
  inGround?: boolean;
  potDiameterCm?: number;
  potHeightCm?: number;
  photo?: string;
  photoHistory: PhotoEntry[];
  lifecycleHistory: PlantLifecycleEvent[];
  geminiPlan?: GeminiPlan;
  createdAt: string;
  archivedAt?: string;
  notes?: string;
  onVacation?: boolean;
}

export interface CareTask {
  id: string;
  plantId: string;
  type: TaskType;
  dueDate: string;
  completedAt?: string;
  snoozedUntil?: string;
  note?: string;
  fertilizerUsed?: string;
}

export interface GeminiModelEntry {
  id: string;
  label: string;
}

export interface AppSettings {
  city: string;
  snoozeDefaultDays: number;
  geminiModel: string;
  geminiModels: GeminiModelEntry[];
  netatmoDeviceId?: string;
  netatmoAccessToken?: string;
  netatmoRefreshToken?: string;
  defaultFertilizerId?: string | null;
}
