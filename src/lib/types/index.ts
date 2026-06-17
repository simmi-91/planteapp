export type GrowthStage = 'frø' | 'spire' | 'ungplante' | 'voksen' | 'blomstring' | 'frøsetting';

export type PlantLifecycleEventType =
  | 'sådd-inn'
  | 'sådd-ute'
  | 'kjøpt'
  | 'stikling'
  | 'deling'
  | 'avlegger'
  | 'plantet-ut'
  | 'priklet'
  | 'ompottet'
  | 'spire'
  | 'ungplante'
  | 'voksen'
  | 'blomstring'
  | 'frøsetting'
  | 'annet';

export const LIFECYCLE_EVENT_LABELS: Record<PlantLifecycleEventType, string> = {
  'sådd-inn': 'Sådd inne',
  'sådd-ute': 'Sådd ute (direktesåing)',
  kjøpt: 'Kjøpt',
  stikling: 'Stikling tatt',
  deling: 'Delt fra morplante',
  avlegger: 'Avlegger / utløper',
  'plantet-ut': 'Plantet ut',
  priklet: 'Priklet / tynnet',
  ompottet: 'Ompottet',
  spire: 'Spirte',
  ungplante: 'Ble ungplante',
  voksen: 'Ble voksen plante',
  blomstring: 'Blomstring startet',
  frøsetting: 'Frøsetting',
  annet: 'Annet',
};

export interface PlantLifecycleEvent {
  type: PlantLifecycleEventType;
  date: string;
  datePrecision: 'day' | 'month';
  notes?: string;
}

export const GROWTH_STAGES: { value: GrowthStage; label: string }[] = [
  { value: 'frø', label: 'Frø' },
  { value: 'spire', label: 'Spire' },
  { value: 'ungplante', label: 'Ungplante' },
  { value: 'voksen', label: 'Voksen plante' },
  { value: 'blomstring', label: 'Blomstring' },
  { value: 'frøsetting', label: 'Frøsetting' },
];

export type LightCondition = 'full-sol' | 'halvskygge' | 'skygge';
export type FertilizerType = 'granulat' | 'flytende' | 'annet';
export type Composition = 'organisk' | 'mineralsk' | 'hjemmelaget';
export type ReleaseSpeed = 'rask' | 'langsom' | 'svært langsom';
export type Role = 'hovednæring' | 'biostimulant' | 'jordforbedrer' | 'supplement' | 'kalsiumkilde';
export type TaskType = 'vanning' | 'gjødsling' | 'ompotting' | 'herding' | 'stadiesjekk' | 'hypping';

export interface Zone {
  id: string;
  name: string;
  isRainExposed: boolean;
  lightCondition: LightCondition;
  hasGrowLight: boolean;
  hasHeatMat: boolean;
  description?: string;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  isOutdoor: boolean;
  zones: Zone[];
}

export interface Pot {
  id: string;
  name: string;
  sizeLiters: number;
  locationId: string;
  zoneId: string;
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
  stage: GrowthStage;
  wateringIntervalDays: number;
  wateringNotes: string;
  fertilizingIntervalDays: number;
  fertilizingRecommendedType: string;
  fertilizingDosageNote: string;
  repottingDates?: string[];
  hyppingDates?: string[];
  hardeningSchedule?: string;
  annualPlan?: AnnualPlanEntry[];
  generalNotes: string;
  seasonalAdjustments?: SeasonalAdjustment[];
}

export interface PhotoEntry {
  photo: string;
  date: string;
  stage: GrowthStage;
}

export interface Plant {
  id: string;
  name: string;
  commonName?: string;
  latinName?: string;
  type: 'staude' | 'ettårig';
  growthStage: GrowthStage;
  locationId: string;
  zoneId: string;
  potId?: string;
  photo?: string;
  photoHistory: PhotoEntry[];
  lifecycleHistory: PlantLifecycleEvent[];
  geminiPlan?: GeminiPlan;
  createdAt: string;
  notes?: string;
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
}
