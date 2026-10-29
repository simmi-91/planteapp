import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export type DayWeather = { date: string; min: number; max: number; precipMm: number; symbol: string | null };
export type SkippableWatering = { scheduleId: string; plantId: string; plantName: string };
export type WeatherResponse =
  | { unset: true }
  | {
      unset: false;
      place: string | null;
      days: DayWeather[];
      frost: { minTemp: number; at: string; plantCount: number; text: string } | null;
      rain: { next24hMm: number; skippable: SkippableWatering[] };
    };
export type Place = { name: string; lat: number; lon: number };

export const useWeather = () =>
  useQuery({
    queryKey: ['weather'],
    queryFn: () => api<WeatherResponse>('/weather'),
    staleTime: 10 * 60_000,
    retry: false,
  });

/** met.no-symbolkode («partlycloudy_day», «lightrainandthunder») til ikon og tekst */
export function symbolInfo(code: string | null): { icon: LucideIcon; label: string } {
  const c = (code ?? '').replace(/_(day|night|polartwilight)$/, '');
  const night = (code ?? '').endsWith('_night');
  if (c.includes('thunder')) return { icon: CloudLightning, label: 'Torden' };
  if (c.includes('snow') || c.includes('sleet')) return { icon: CloudSnow, label: c.includes('sleet') ? 'Sludd' : 'Snø' };
  if (c.includes('rain')) return { icon: c.includes('light') ? CloudDrizzle : CloudRain, label: c.includes('light') ? 'Lett regn' : 'Regn' };
  if (c === 'fog') return { icon: CloudFog, label: 'Tåke' };
  if (c === 'cloudy') return { icon: Cloud, label: 'Skyet' };
  if (c === 'partlycloudy') return { icon: night ? CloudMoon : CloudSun, label: 'Delvis skyet' };
  if (c === 'fair') return { icon: night ? Moon : Sun, label: 'Lettskyet' };
  if (c === 'clearsky') return { icon: night ? Moon : Sun, label: 'Klart' };
  return { icon: Cloud, label: 'Skyet' };
}

/** Minustegn og gradetegn: «−3°» */
export const deg = (n: number) => `${String(n).replace('-', '−')}°`;

/** Nettleserens posisjon, avrundet til ~1 km */
export function getPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Nettleseren har ikke posisjon'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 }),
      () => reject(new Error('Fikk ikke tilgang til posisjonen')),
      { timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  });
}
