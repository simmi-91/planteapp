import { useQuery } from '@tanstack/react-query';
import { api } from './api';

// Klimadata fra Netatmo per sted (#18) og målt temperatur ute (#19b)

export type ClimateDay = {
  date: string;
  tempMin: number | null;
  tempMax: number | null;
  tempAvg: number | null;
  humidityMin: number | null;
  humidityMax: number | null;
  humidityAvg: number | null;
};

/** Speiler MeasuredPlace i src/server/lib/measuredCore.ts */
export type MeasuredPlace = {
  locationId: string;
  name: string;
  temperature: number | null;
  minTempToday: number | null;
  measuredAt: string | null;
};

export const useLocationClimate = (locationId: string | null | undefined, days = 30, enabled = true) =>
  useQuery({
    queryKey: ['climate', locationId, days],
    queryFn: () => api<{ days: ClimateDay[] }>(`/locations/${locationId}/climate?days=${days}`).then((r) => r.days),
    enabled: enabled && !!locationId,
    staleTime: 10 * 60_000,
    retry: false,
  });

export const useMeasured = () =>
  useQuery({
    queryKey: ['weather', 'measured'],
    queryFn: () => api<{ places: MeasuredPlace[] }>('/weather/measured').then((r) => r.places),
    staleTime: 10 * 60_000,
    retry: false,
  });

/** 1 desimal med komma og minustegn: «−2,5» */
export const temp1 = (n: number) => String(Math.round(n * 10) / 10).replace('-', '−').replace('.', ',');
