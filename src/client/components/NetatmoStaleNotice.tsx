import { CloudOff } from 'lucide-react';
import { Link } from 'react-router';
import { useNetatmoStatus } from '../lib/netatmo';

const STALE_MS = 48 * 3600_000;
const day = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', timeZone: 'Europe/Oslo' });

/** På I dag: Netatmo-målingene er mer enn 2 døgn gamle (eller aldri hentet). Viser ikke forbigående feil. */
export function NetatmoStaleNotice() {
  const status = useNetatmoStatus().data;
  if (!status?.connected) return null;
  const last = status.lastSyncAt ? new Date(status.lastSyncAt) : null;
  // Ikke mas rett etter tilkobling: første henting kan ta litt tid
  const since = last ?? (status.connectedAt ? new Date(status.connectedAt) : null);
  if (!since || Date.now() - since.getTime() < STALE_MS) return null;

  return (
    <div role="status" className="flex items-start gap-3 rounded-3xl bg-surface p-4">
      <CloudOff size={20} aria-hidden className="mt-0.5 shrink-0" />
      <p className="min-w-0 flex-1">
        <span className="font-medium">{last ? `Netatmo-målingene er ikke oppdatert siden ${day.format(last)}` : 'Netatmo har ikke hentet målinger ennå'}</span>
        {status.lastError && <span className="block text-sm text-subtle">{status.lastError}</span>}
        <Link to="/innstillinger/netatmo" className="mt-1 inline-flex min-h-9 items-center text-sm font-medium underline">
          Sjekk Netatmo
        </Link>
      </p>
    </div>
  );
}
