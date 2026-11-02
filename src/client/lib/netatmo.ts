import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './api';

// Netatmo-tilkobling (innstillinger). Formene speiler API-et i docs/PLAN.md.

export type NetatmoStatus = {
  configured: { clientId: boolean; clientSecret: boolean; encKey: boolean };
  redirectUri: string;
  connected: boolean;
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
};

/** Speiler NetatmoModule i src/server/lib/netatmo.ts */
export type NetatmoModule = {
  moduleId: string;
  deviceId: string;
  name: string;
  stationName: string;
  type: string;
  kind: 'inne' | 'ute';
  temperature: number | null;
  humidity: number | null;
  minTempToday: number | null;
  maxTempToday: number | null;
  measuredAt: string | null;
  battery: number | null;
  reachable: boolean;
};

const statusKey = ['netatmo', 'status'];
const modulesKey = ['netatmo', 'modules'];

export const useNetatmoStatus = () =>
  useQuery({ queryKey: statusKey, queryFn: () => api<NetatmoStatus>('/netatmo/status'), staleTime: 0 });

export const useNetatmoModules = (enabled: boolean) =>
  useQuery({
    queryKey: modulesKey,
    queryFn: () => api<{ modules: NetatmoModule[] }>('/netatmo/modules').then((r) => r.modules),
    enabled,
    retry: false,
  });

export function useNetatmoToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (refreshToken: string) =>
      api<{ connected: boolean }>('/netatmo/token', { method: 'POST', body: JSON.stringify({ refreshToken }) }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['netatmo'] }),
  });
}

export function useNetatmoDisconnect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<unknown>('/netatmo', { method: 'DELETE' }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['netatmo'] }),
  });
}

export function useNetatmoSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ locations: number; days: number }>('/netatmo/sync', { method: 'POST' }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['netatmo'] }),
  });
}

/** Knytter et sted til en modul (eller fjerner koblingen med null) */
export function useSetLocationModule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, module }: { id: string; module: { moduleId: string; deviceId: string } | null }) =>
      api<unknown>(`/locations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ netatmoModuleId: module?.moduleId ?? null, netatmoDeviceId: module?.deviceId ?? null }),
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['locations'] }),
  });
}

/** Norsk feiltekst ut fra svaret fra serveren */
export function netatmoErrorText(err: unknown): string {
  if (!(err instanceof ApiError)) return 'Fikk ikke kontakt med serveren. Prøv igjen.';
  let detail = '';
  try {
    const body = JSON.parse(err.message);
    if (typeof body?.error === 'string') detail = body.error;
  } catch {
    /* ren tekst */
  }
  switch (err.status) {
    case 400:
      return detail || 'Netatmo godtok ikke det du limte inn. Sjekk at du har kopiert hele Refresh Token.';
    case 401:
      return 'Tilkoblingen til Netatmo er utløpt. Koble til på nytt.';
    case 404:
    case 501:
      return 'Innhenting av data er ikke klar ennå.';
    case 409:
      return 'Du er ikke koblet til Netatmo. Koble til først.';
    case 502:
      return 'Netatmo svarer ikke akkurat nå. Prøv igjen om litt.';
    case 503:
      return detail
        ? `Netatmo er ikke ferdig satt opp på serveren: ${detail}`
        : 'Netatmo er ikke ferdig satt opp på serveren. Sjekk at alle tre variablene står i .env, og start appen på nytt.';
    default:
      return detail || 'Noe gikk galt. Prøv igjen.';
  }
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .trim();

/** Første modul hvis navn ligner stedets navn (eller omvendt), ellers undefined */
export function suggestModule(locationName: string, modules: NetatmoModule[]): NetatmoModule | undefined {
  const loc = norm(locationName);
  if (!loc) return undefined;
  return modules.find((m) => {
    const n = norm(m.name);
    return n && (n.includes(loc) || loc.includes(n));
  });
}

export function minutesAgo(iso: string | null, now = Date.now()): string | null {
  if (!iso) return null;
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'nå nettopp';
  if (min < 60) return `${min} min siden`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} t siden`;
  return `${Math.round(h / 24)} dager siden`;
}
