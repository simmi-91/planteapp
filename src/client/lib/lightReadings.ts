import { useQuery } from '@tanstack/react-query';
import type { LightLevel } from '../../shared/light';
import { api } from './api';

export type LightMethod = 'exposure' | 'luma';
export type LightReadingRow = {
  id: string;
  measuredAt: string;
  lux: number;
  lightLevel: LightLevel;
  method: LightMethod;
  cloudCover: number | null;
  weatherSymbol: string | null;
};
export type NewReading = { lux: number; lightLevel: LightLevel; method: LightMethod; measuredAt: string };

export const lightReadingsKey = (zoneId?: string) => ['light-readings', zoneId];

export const useLightReadings = (zoneId?: string) =>
  useQuery({
    queryKey: lightReadingsKey(zoneId),
    enabled: !!zoneId,
    queryFn: () => api<{ readings: LightReadingRow[] }>(`/zones/${zoneId}/light-readings`).then((r) => r.readings),
  });

export const addReading = (zoneId: string, r: NewReading) =>
  api(`/zones/${zoneId}/light-readings`, { method: 'POST', body: JSON.stringify(r) });

export const deleteReading = (zoneId: string, id: string) => api(`/zones/${zoneId}/light-readings/${id}`, { method: 'DELETE' });
