import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './api';
import type { POT_MATERIALS } from './inventory';

// Ny plante og redigering (server: routes/plantEdit.ts)

export const RECURRING = ['vanning', 'gjødsling', 'dusjing'] as const;
export const ONE_OFF = ['ompotting', 'hypping'] as const;
export type Recurring = (typeof RECURRING)[number];
export type OneOff = (typeof ONE_OFF)[number];

export type PlantFields = {
  name: string;
  commonName: string | null;
  latinName: string | null;
  lifespan: 'staude' | 'ettårig' | null;
  zoneId: string | null;
  potId: string | null;
  inGround: boolean;
  potDiameterCm: number | null;
  potMaterial: (typeof POT_MATERIALS)[number] | null;
  hasDrainage: boolean | null;
  soil: string | null;
  notes: string | null;
};

export type ScheduleInput =
  | { taskType: Recurring; enabled: boolean; intervalDays: number | null; keepSeasonal?: boolean }
  | { taskType: OneOff; enabled: boolean; dueOn: string | null };

export type EditSchedule = {
  taskType: string;
  intervalDays: number | null;
  seasonalIntervals: { months: number[]; intervalDays: number }[] | null;
  dueOn: string | null;
  enabled: boolean;
};

export type PlantEditData = {
  plant: PlantFields & { id: string; coverPhotoId: string | null };
  schedules: EditSchedule[];
  photos: { id: string; takenOn: string }[];
};

export const editKey = (id: string) => ['plants', id, 'edit'];

export const usePlantEdit = (id: string | undefined) =>
  useQuery({
    queryKey: editKey(id ?? ''),
    queryFn: () => api<PlantEditData>(`/plants/${encodeURIComponent(id!)}/edit`),
    enabled: !!id,
    // Skjemaet fylles én gang; ikke hent på nytt midt i redigeringen
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

/** Laster opp med fetch (api() setter JSON-header, som ødelegger multipart) */
export async function uploadPhoto(plantId: string, file: File, cover = false) {
  const body = new FormData();
  body.append('file', file);
  if (cover) body.append('cover', '1');
  const res = await fetch(`/api/plants/${encodeURIComponent(plantId)}/photos`, { method: 'POST', body, credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return res.json() as Promise<{ id: string; cover: boolean }>;
}

export const deletePhoto = (plantId: string, photoId: string) =>
  api<{ coverPhotoId: string | null }>(`/plants/${encodeURIComponent(plantId)}/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' });

export const setCover = (plantId: string, coverPhotoId: string | null) =>
  api(`/plants/${encodeURIComponent(plantId)}`, { method: 'PATCH', body: JSON.stringify({ coverPhotoId }) });

/** Etter lagring: liste, detalj, I dag og antall planter i soner/potter */
export function useInvalidatePlant() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['plants'] }),
      qc.invalidateQueries({ queryKey: ['tasks'] }),
      qc.invalidateQueries({ queryKey: ['locations'] }),
      qc.invalidateQueries({ queryKey: ['pots'] }),
    ]);
}

/** Feilmelding fra API-et som tekst til brukeren */
export function errorText(err: unknown, fallback: string) {
  if (err instanceof ApiError) {
    if (err.status === 413) return 'Bildet er for stort (maks 20 MB).';
    try {
      const body = JSON.parse(err.message);
      if (typeof body.error === 'string') return body.error;
    } catch {
      /* ikke JSON */
    }
  }
  return fallback;
}
