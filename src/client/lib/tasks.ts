import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from './api';

export type TaskType =
  | 'vanning'
  | 'gjødsling'
  | 'ompotting'
  | 'hypping'
  | 'dusjing'
  | 'sprøyting'
  | 'beskjæring'
  | 'rotering'
  | 'rengjøring'
  | 'vekk-opp'
  | 'egen';

export type DueTask = {
  scheduleId: string;
  plantId: string;
  plantName: string;
  latinName: string | null;
  photoId: string | null;
  locationId: string | null;
  locationName: string | null;
  zoneName: string | null;
  potId: string | null;
  potName: string | null;
  taskType: TaskType;
  customLabel: string;
  due: string;
  lastDone: string | null;
  oneOff: boolean;
};

export type TasksResponse = {
  today: string;
  tasks: DueTask[];
  /** Satt mens hjemmet er borte */
  away: { from: string; until: string } | null;
  /** Satt de første dagene etter hjemkomst */
  welcomeBack: { until: string; count: number } | null;
  vacationPlants: number;
  /** Steder med hetebølge eller varmere enn vanlig nå (målt med Netatmo), med antall planter som vannes der */
  heat?: HeatPlace[];
  /** Forslag om dvale, arkivering og oppvåkning for planter ute (målt klima). Aldri automatisk. */
  dormancySuggestions?: DormancySuggestion[];
  /** Planer som er hoppet over de siste gangene, per type (ikke vanning) */
  skipSuggestions?: SkipSuggestion[];
};
export type SkipSuggestion = { taskType: TaskType; plants: { scheduleId: string; plantId: string; plantName: string }[] };
export type DormancyKind = 'dvale' | 'arkiver' | 'vekk';
export type DormancySuggestion = { plantId: string; plantName: string; locationId: string; locationName: string; kind: DormancyKind; reason: string };
export type HeatPlace = { locationId: string; name: string; level: 'varmt' | 'hetebølge'; recent: number; normal: number; delta: number; factor: number; plants: number };
export type Fertilizer = { id: string; name: string; type: string };
export type Outcome = 'utført' | 'hoppet-over';
export type DoneItem = { scheduleId: string; occurredOn?: string; note?: string; fertilizerId?: string | null };
export type SnoozePrevious = { scheduleId: string; snoozedUntil: string | null; learnedFactor?: number }[];

const DAYS = 14;
const tasksKey = ['tasks', DAYS] as const;
const mutationKey = ['tasks-mutation'];

export const useTasks = () =>
  useQuery({ queryKey: tasksKey, queryFn: () => api<TasksResponse>(`/tasks?days=${DAYS}`) });

export const useFertilizers = (enabled: boolean) =>
  useQuery({ queryKey: ['fertilizers'], queryFn: () => api<Fertilizer[]>('/fertilizers'), enabled, staleTime: 5 * 60_000 });

/** Fjerner radene fra cachen med en gang; returnerer øyeblikksbildet for tilbakerulling. */
async function removeOptimistic(qc: QueryClient, ids: string[]) {
  await qc.cancelQueries({ queryKey: ['tasks'] });
  const prev = qc.getQueryData<TasksResponse>(tasksKey);
  if (prev) {
    const set = new Set(ids);
    qc.setQueryData<TasksResponse>(tasksKey, { ...prev, tasks: prev.tasks.filter((t) => !set.has(t.scheduleId)) });
  }
  return { prev };
}

// Ved mange raske trykk: hent på nytt først når siste mutasjon er ferdig, så rader ikke blinker tilbake
function settle(qc: QueryClient) {
  if (qc.isMutating({ mutationKey }) === 1) qc.invalidateQueries({ queryKey: ['tasks'] });
}

export function useCompleteTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey,
    mutationFn: (vars: { items: DoneItem[]; outcome?: Outcome }) =>
      api<{ eventIds: string[] }>('/tasks/done', { method: 'POST', body: JSON.stringify(vars) }),
    onMutate: (vars) => removeOptimistic(qc, vars.items.map((i) => i.scheduleId)),
    onError: (_err, _vars, ctx) => ctx?.prev && qc.setQueryData(tasksKey, ctx.prev),
    onSettled: () => settle(qc),
  });
}

export function useSnoozeTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey,
    mutationFn: (vars: { scheduleIds: string[]; days?: number; until?: string }) =>
      api<{ until: string; previous: SnoozePrevious }>('/tasks/snooze', { method: 'POST', body: JSON.stringify(vars) }),
    onMutate: (vars) => removeOptimistic(qc, vars.scheduleIds),
    onError: (_err, _vars, ctx) => ctx?.prev && qc.setQueryData(tasksKey, ctx.prev),
    onSettled: () => settle(qc),
  });
}

export async function undoEvents(qc: QueryClient, eventIds: string[]) {
  await api('/events/undo', { method: 'POST', body: JSON.stringify({ eventIds }) });
  await qc.invalidateQueries({ queryKey: ['tasks'] });
}

export async function undoSnooze(qc: QueryClient, previous: SnoozePrevious) {
  await api('/tasks/unsnooze', { method: 'POST', body: JSON.stringify({ previous }) });
  await qc.invalidateQueries({ queryKey: ['tasks'] });
}

// --- Datoer (YYYY-MM-DD tolkes som lokal dato) ---

export function parseDate(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function daysBetween(from: string, to: string) {
  const [a, b] = [from, to].map((s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  });
  return Math.round((b - a) / 86_400_000);
}

export function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const weekday = new Intl.DateTimeFormat('nb-NO', { weekday: 'long' });
const longDate = new Intl.DateTimeFormat('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' });

/** «I morgen», «lørdag» (innen en uke) eller «fredag 31. oktober». */
export function relativeDay(date: string, today: string, withDate = true) {
  const diff = daysBetween(today, date);
  if (diff === 0) return 'i dag';
  if (diff === 1) return 'i morgen';
  if (!withDate && diff > 1 && diff < 7) return weekday.format(parseDate(date));
  return longDate.format(parseDate(date));
}

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
