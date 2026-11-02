import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './api';

// Steder, soner, potter og gjødsel (innstillinger)

export const LIGHT_LEVELS = ['mørkt', 'skygge', 'indirekte', 'sol'] as const;
export const WINDOW_DIRECTIONS = ['N', 'NØ', 'Ø', 'SØ', 'S', 'SV', 'V', 'NV'] as const;
export const HUMIDITY = ['lav', 'normal', 'høy'] as const;
export const POT_MATERIALS = ['plast', 'terrakotta', 'keramikk', 'tre', 'stoff', 'metall', 'glass', 'annet'] as const;
export const FERT_TYPES = ['granulat', 'flytende', 'annet'] as const;
export const FERT_COMPOSITIONS = ['organisk', 'mineralsk', 'hjemmelaget'] as const;
export const FERT_ROLES = ['hovednæring', 'biostimulant', 'jordforbedrer', 'supplement', 'kalsiumkilde'] as const;
export const FERT_RELEASE = ['rask', 'langsom', 'svært langsom'] as const;

export type ZoneInput = {
  name: string;
  description: string | null;
  lightLevel: (typeof LIGHT_LEVELS)[number] | null;
  windowDirection: (typeof WINDOW_DIRECTIONS)[number] | null;
  distanceToWindowCm: number | null;
  luxSummer: number | null;
  luxWinter: number | null;
  humidity: (typeof HUMIDITY)[number] | null;
  isRainExposed: boolean;
  hasGrowLight: boolean;
  growLightHours: number | null;
  hasHeatMat: boolean;
  nearHeatSource: boolean;
};
export type Zone = ZoneInput & { id: string; locationId: string; sortOrder: number; plantCount: number };

export type LocationInput = {
  name: string;
  description: string | null;
  isOutdoor: boolean;
  tempSummerAvg: number | null;
  tempWinterAvg: number | null;
};
// Desimaler kommer som streng fra API-et
export type Location = Omit<LocationInput, 'tempSummerAvg' | 'tempWinterAvg'> & {
  id: string;
  tempSummerAvg: string | null;
  tempWinterAvg: string | null;
  sortOrder: number;
  zones: Zone[];
  netatmoModuleId?: string | null;
  netatmoDeviceId?: string | null;
};

export type PotInput = {
  name: string;
  zoneId: string | null;
  sizeLiters: number | null;
  diameterCm: number | null;
  material: (typeof POT_MATERIALS)[number] | null;
  hasDrainage: boolean | null;
  onVacation: boolean;
};
export type Pot = Omit<PotInput, 'sizeLiters'> & { id: string; sizeLiters: string | null; plantCount: number };

export type FertilizerInput = {
  name: string;
  type: (typeof FERT_TYPES)[number];
  composition: (typeof FERT_COMPOSITIONS)[number] | null;
  npk: string | null;
  role: (typeof FERT_ROLES)[number] | null;
  releaseSpeed: (typeof FERT_RELEASE)[number] | null;
  minIntervalDays: number | null;
  frequency: string | null;
  dose: string | null;
  usage: string | null;
  bestFor: string | null;
  avoidFor: string | null;
  warnings: string | null;
  quantityNote: string | null;
  active: boolean;
};
export type FertilizerFull = FertilizerInput & { id: string; usedCount: number };

const locationsKey = ['locations'];
const potsKey = ['pots'];
const fertKey = ['fertilizers', 'all'];

export const useLocations = () => useQuery({ queryKey: locationsKey, queryFn: () => api<Location[]>('/locations') });
export const usePots = () => useQuery({ queryKey: potsKey, queryFn: () => api<Pot[]>('/pots') });
export const useAllFertilizers = () =>
  useQuery({ queryKey: fertKey, queryFn: () => api<FertilizerFull[]>('/fertilizers?all=1') });

/** Feilsvar fra API-et som JSON (f.eks. 409 med antall planter), eller null */
export function errorBody(err: unknown): Record<string, unknown> | null {
  if (!(err instanceof ApiError)) return null;
  try {
    return JSON.parse(err.message);
  } catch {
    return null;
  }
}

type Req = { method: 'POST' | 'PATCH' | 'DELETE'; path: string; body?: unknown };
const send = ({ method, path, body }: Req) =>
  api<unknown>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/** Lagring fra skjema. Etterpå hentes alt som viser steder, soner, potter eller gjødsel på nytt. */
export function useSave(kind: 'places' | 'pots' | 'fertilizers') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSettled: () => {
      if (kind === 'fertilizers') {
        qc.invalidateQueries({ queryKey: ['fertilizers'] });
        qc.invalidateQueries({ queryKey: ['settings'] });
      } else {
        qc.invalidateQueries({ queryKey: locationsKey });
        qc.invalidateQueries({ queryKey: potsKey });
        qc.invalidateQueries({ queryKey: ['tasks'] });
      }
    },
  });
}

/** Bytter plass med naboen. Optimistisk: lista endres med en gang, rulles tilbake ved feil. */
export function useReorder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { kind: 'locations' | 'zones'; ids: string[] }) =>
      api(`/${vars.kind}/reorder`, { method: 'POST', body: JSON.stringify({ ids: vars.ids }) }),
    onMutate: async ({ kind, ids }) => {
      await qc.cancelQueries({ queryKey: locationsKey });
      const prev = qc.getQueryData<Location[]>(locationsKey);
      if (prev) {
        const pos = new Map(ids.map((id, i) => [id, i]));
        const sort = <T extends { id: string }>(list: T[]) =>
          [...list].sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
        qc.setQueryData<Location[]>(
          locationsKey,
          kind === 'locations'
            ? sort(prev)
            : prev.map((l) => (l.zones.some((z) => pos.has(z.id)) ? { ...l, zones: sort(l.zones) } : l)),
        );
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => ctx?.prev && qc.setQueryData(locationsKey, ctx.prev),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: locationsKey });
      qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

/** Ny rekkefølge der elementet på `index` er flyttet ett hakk opp (-1) eller ned (+1) */
export function moved(ids: string[], index: number, dir: -1 | 1) {
  const next = [...ids];
  const j = index + dir;
  if (j < 0 || j >= next.length) return null;
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

// --- Skjemahjelpere: tall i inputfelt er strenger ---

export const numOrNull = (s: string) => {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
export const intOrNull = (s: string) => {
  const n = numOrNull(s);
  return n == null ? null : Math.round(n);
};
export const str = (v: string | number | null | undefined) => (v == null ? '' : String(v));
export const textOrNull = (s: string) => s.trim() || null;
/** «23.5» → «23,5» */
export const decimal = (s: string | null) => (s == null ? null : String(Number(s)).replace('.', ','));
