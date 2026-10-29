import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { parseDate, type TaskType } from './tasks';

export type PlantListItem = {
  id: string;
  name: string;
  commonName: string | null;
  latinName: string | null;
  status: 'aktiv' | 'dvale';
  wakeUpOn: string | null;
  onVacation: boolean;
  archivedAt: string | null;
  photoId: string | null;
  zoneName: string | null;
  locationId: string | null;
  locationName: string | null;
  lastDone: Partial<Record<'vanning' | 'gjødsling', string>>;
};

export type DueSkip = 'avslått' | 'arkivert' | 'dvale' | 'ikke-dvale' | 'ferie' | 'ikke-nå' | 'pause' | 'ingen-dato';

export type PlantSchedule = {
  id: string;
  taskType: TaskType;
  customLabel: string;
  intervalDays: number | null;
  seasonalIntervals: { months: number[]; intervalDays: number }[] | null;
  dueOn: string | null;
  snoozedUntil: string | null;
  enabled: boolean;
  learnedFactor: number;
  due: string | null;
  skip: DueSkip | null;
  intervalNow: number | null;
  seasonalNow: number | null;
  lastDone: string | null;
};

export type PlantEvent = {
  id: string;
  kind: 'stell' | 'milepæl';
  type: string;
  actions: string[] | null;
  outcome: 'utført' | 'hoppet-over';
  occurredOn: string;
  datePrecision: 'day' | 'month';
  note: string | null;
  fertilizerName: string | null;
  source: 'app' | 'push' | 'import';
};

export type PlantPhoto = { id: string; takenOn: string; eventId: string | null; width: number | null; height: number | null };

export type PlantDetail = {
  today: string;
  plant: {
    id: string;
    name: string;
    commonName: string | null;
    latinName: string | null;
    lifespan: 'staude' | 'ettårig' | null;
    status: 'aktiv' | 'dvale';
    wakeUpOn: string | null;
    inGround: boolean;
    potDiameterCm: number | null;
    potMaterial: string | null;
    hasDrainage: boolean | null;
    soil: string | null;
    coverPhotoId: string | null;
    onVacation: boolean;
    notes: string | null;
    archivedAt: string | null;
    archiveNote: string | null;
    createdAt: string;
  };
  zone: { id: string; name: string; lightLevel: string | null; humidity: string | null } | null;
  location: { id: string; name: string; isOutdoor: boolean } | null;
  pot: {
    id: string;
    name: string;
    sizeLiters: string | null;
    diameterCm: number | null;
    material: string | null;
    hasDrainage: boolean | null;
    onVacation: boolean;
  } | null;
  schedules: PlantSchedule[];
  events: PlantEvent[];
  photos: PlantPhoto[];
};

export const usePlants = () => useQuery({ queryKey: ['plants'], queryFn: () => api<PlantListItem[]>('/plants') });

export const usePlant = (id: string) =>
  useQuery({ queryKey: ['plants', id], queryFn: () => api<PlantDetail>(`/plants/${encodeURIComponent(id)}`) });

// --- Datoer ---

const dayMonth = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'long' });
const dayMonthYear = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' });
const monthYear = new Intl.DateTimeFormat('nb-NO', { month: 'long', year: 'numeric' });

/** «29. oktober» (i år), «3. juni 2025», eller «juni 2026» når bare måneden er kjent */
export function formatDate(date: string, today: string, precision: 'day' | 'month' = 'day') {
  const d = parseDate(date.slice(0, 10));
  if (precision === 'month') return monthYear.format(d);
  return date.slice(0, 4) === today.slice(0, 4) ? dayMonth.format(d) : dayMonthYear.format(d);
}

/** «i dag», «i går», «3 d siden» */
export function ago(days: number) {
  if (days <= 0) return 'i dag';
  if (days === 1) return 'i går';
  return `${days} d siden`;
}

/** Notater fra v1-diagnoser er lagret som JSON */
export type Diagnosis = {
  plantGuess?: string;
  healthy?: boolean;
  diagnosis: string;
  cause?: string;
  treatment?: string[] | string;
  prevention?: string;
  severity?: string;
};

export function parseDiagnosis(note: string | null): Diagnosis | null {
  if (!note || !note.trimStart().startsWith('{')) return null;
  try {
    const j = JSON.parse(note) as unknown;
    return j && typeof j === 'object' && typeof (j as Diagnosis).diagnosis === 'string' ? (j as Diagnosis) : null;
  } catch {
    return null;
  }
}
