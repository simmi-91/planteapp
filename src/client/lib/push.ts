import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from './api';

// Service worker (public/sw.js) og Web Push. Abonnementet gjelder denne nettleseren/enheten.

export const pushSupported =
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Registrerer service workeren, og oppdaterer I dag når et varselknappetrykk har endret oppgavene */
export function registerServiceWorker(qc: QueryClient) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch((err) => console.error('Service worker feilet:', err));
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'tasks-changed') qc.invalidateQueries({ queryKey: ['tasks'] });
  });
}

const subscriptionKey = ['push-subscription'];

async function currentSubscription() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

const saveSubscription = (sub: PushSubscription) => api('/push/subscribe', { method: 'POST', body: JSON.stringify(sub.toJSON()) });

/** Om denne enheten abonnerer. Sender abonnementet til serveren på nytt, i tilfelle det er ryddet bort der. */
export const usePushSubscription = () =>
  useQuery({
    queryKey: subscriptionKey,
    enabled: pushSupported,
    queryFn: async () => {
      const sub = await currentSubscription();
      if (sub && Notification.permission === 'granted') await saveSubscription(sub);
      return { subscribed: !!sub, permission: Notification.permission };
    },
  });

export function useEnablePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Varsler er blokkert. Tillat varsler for appen i nettleser- eller telefoninnstillingene.');
      const { publicKey } = await api<{ publicKey: string | null }>('/push/key');
      if (!publicKey) throw new Error('Push er ikke satt opp på serveren ennå.');
      const reg = await navigator.serviceWorker.ready;
      // Gammelt abonnement med en annen nøkkel må fjernes før nytt kan lages
      const old = await reg.pushManager.getSubscription();
      if (old) await old.unsubscribe();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
      await saveSubscription(sub);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: subscriptionKey }),
  });
}

export function useDisablePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const sub = await currentSubscription();
      if (!sub) return;
      await api('/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    },
    onSettled: () => qc.invalidateQueries({ queryKey: subscriptionKey }),
  });
}

export const useTestPush = () =>
  useMutation({ mutationFn: () => api<{ sent: number; removed: number; failed: number }>('/push/test', { method: 'POST' }) });
