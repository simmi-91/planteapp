import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Me, type Settings } from './api';

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<{ user: Me | null }>('/auth/me') });

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') });

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => api<Settings>('/settings', { method: 'PATCH', body: JSON.stringify(patch) }),
    // Optimistisk: UI-et endres med en gang, rulles tilbake ved feil
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ['settings'] });
      const prev = qc.getQueryData<Settings>(['settings']);
      if (prev) qc.setQueryData<Settings>(['settings'], { ...prev, ...patch });
      return { prev };
    },
    onError: (_err, _patch, ctx) => ctx?.prev && qc.setQueryData(['settings'], ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  });
}

/** Venstrehånd: handlingsknapper (avkrysning, utsett, +) på venstre side. */
export function useHandedness() {
  return useSettings().data?.handedness ?? 'right';
}
