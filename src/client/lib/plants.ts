import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  /** Plantefelt milepælen endret: { zoneId: { from, to } } */
  changes: Partial<Record<PlantField, { from: unknown; to: unknown }>> | null;
  /** Felt som fortsatt har «til»-verdien og kan settes tilbake ved sletting; 'plan' = intervallene fra «Ny plan» */
  restorable: (PlantField | 'plan')[];
};

export type PlantField =
  | 'zoneId'
  | 'potId'
  | 'potDiameterCm'
  | 'potMaterial'
  | 'hasDrainage'
  | 'soil'
  | 'inGround'
  | 'status'
  | 'wakeUpOn'
  | 'archivedAt'
  | 'archiveNote';

export type Adjustment = { id: string; eventId: string | null; taskType: TaskType; factor: number; reason: string; endsOn: string };

export type PlantSet = Partial<{
  zoneId: string | null;
  potId: string | null;
  potDiameterCm: number | null;
  potMaterial: string | null;
  hasDrainage: boolean | null;
  soil: string | null;
  inGround: boolean;
}>;

export type NewMilestone = {
  type: string;
  occurredOn: string;
  datePrecision: 'day' | 'month';
  note?: string | null;
  actions?: string[] | null;
  set?: PlantSet;
};

export type MilestonePatch = Partial<Pick<NewMilestone, 'type' | 'occurredOn' | 'datePrecision' | 'note' | 'actions'>>;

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
    zoneId: string | null;
    potId: string | null;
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
  adjustments: Adjustment[];
  /** Forslag til vekk-opp-dato fra AI-planens årsplan */
  wakeSuggestion: string | null;
  /** Når AI-planen sist ble laget */
  aiPlanAt?: string | null;
};

export const usePlants = () => useQuery({ queryKey: ['plants'], queryFn: () => api<PlantListItem[]>('/plants') });

export const usePlant = (id: string) =>
  useQuery({ queryKey: ['plants', id], queryFn: () => api<PlantDetail>(`/plants/${encodeURIComponent(id)}`) });

/** Hendelser endrer både planten, listen og fristene på I dag */
function useEventMutation<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ['plants'] }), qc.invalidateQueries({ queryKey: ['tasks'] })]),
  });
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const useCreateMilestone = (plantId: string) =>
  useEventMutation((m: NewMilestone) => api<{ eventId: string }>(`/plants/${plantId}/events`, json('POST', m)));

export const useUpdateEvent = (plantId: string) =>
  useEventMutation(({ id, ...patch }: MilestonePatch & { id: string }) => api<{ ok: true }>(`/plants/${plantId}/events/${id}`, json('PATCH', patch)));

export const useDeleteEvent = (plantId: string) =>
  useEventMutation(({ id, restore }: { id: string; restore: boolean }) =>
    api<{ ok: true; restored: PlantField[] }>(`/plants/${plantId}/events/${id}${restore ? '?restore=1' : ''}`, json('DELETE')),
  );

/** Ferie / vanningssystem på planten: ingen vanning på I dag */
export const usePlantVacation = (plantId: string) =>
  useEventMutation((on: boolean) => api<{ onVacation: boolean }>(`/plants/${plantId}/vacation`, json('POST', { on })));

export type StatusAction = 'archive' | 'unarchive' | 'dormancy' | 'wake';

/** Arkiver, gjenopprett, sett i dvale og vekk opp. Logges som milepæler på serveren. */
export const usePlantStatus = (plantId: string) =>
  useEventMutation(({ action, ...body }: { action: StatusAction; date?: string; note?: string | null; wakeUpOn?: string | null }) =>
    api<{ eventId: string }>(`/plants/${plantId}/${action}`, json('POST', body)),
  );

export type WakeSuggestion = { date: string; reason: string; signs: string | null; source: 'årsplan' | 'ai' | 'regel' };

/** Forslag til vekk-opp-dato (årsplan, AI eller standard). Kan ta noen sekunder når AI svarer. */
export const useWakeSuggestion = (plantId: string) =>
  useQuery({
    queryKey: ['plants', plantId, 'wake-suggestion'],
    queryFn: () => api<WakeSuggestion>(`/plants/${encodeURIComponent(plantId)}/wake-suggestion`),
    staleTime: 5 * 60_000,
    retry: false,
  });

/** Endrer vekk-opp-datoen for en plante i dvale */
export const useWakeDate = (plantId: string) =>
  useEventMutation((wakeUpOn: string | null) => api<{ wakeUpOn: string | null }>(`/plants/${plantId}/wake-date`, json('PATCH', { wakeUpOn })));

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
  summary?: string;
  /** v2: sammendrag av oppfølgingschatten */
  chatSummary?: string;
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
