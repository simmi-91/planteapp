import { useQueryClient } from '@tanstack/react-query';
import { Droplets, ListPlus } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Toast, type ToastData } from '../components';
import { bulkCare, undoBulk } from '../lib/bulk';
import { BulkSheet } from './BulkCare';

/**
 * Registrer stell for én plante fra plantesiden, også når den ikke står på I dag.
 * «Vann nå» registrerer vanning i dag. «Mer stell» åpner arket med gjødsling, dusjing, annet og valgfri dato.
 * Har planten en plan, flyttes fristen som vanlig; ellers lagres bare hendelsen.
 */
export function PlantCareActions({ plantId, today }: { plantId: string; today: string }) {
  const qc = useQueryClient();
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);
  const closeToast = useCallback(() => setToast(null), []);

  const show = (message: string, eventIds?: string[]) =>
    setToast({
      id: ++toastId.current,
      message,
      onUndo: eventIds && (() => void undoBulk(qc, eventIds).catch(() => show('Kunne ikke angre. Prøv igjen.'))),
    });

  function water() {
    setBusy(true);
    bulkCare(qc, { plantIds: [plantId], taskType: 'vanning' })
      .then(({ eventIds }) => show('Vanning registrert', eventIds))
      .catch(() => show('Kunne ikke lagre. Prøv igjen.'))
      .finally(() => setBusy(false));
  }

  return (
    <>
      <div className="flex flex-wrap justify-end gap-2">
        <button
          onClick={water}
          disabled={busy}
          className="flex min-h-11 items-center gap-1.5 rounded-full bg-primary pr-4 pl-3 text-sm font-semibold text-on-primary disabled:opacity-60"
        >
          <Droplets size={18} aria-hidden /> Vann nå
        </button>
        <button onClick={() => setSheet(true)} className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface pr-4 pl-3 text-sm font-medium">
          <ListPlus size={18} aria-hidden /> Mer stell
        </button>
      </div>
      {sheet && (
        <BulkSheet
          plantIds={[plantId]}
          today={today}
          onClose={() => setSheet(false)}
          onDone={(eventIds, message) => {
            setSheet(false);
            show(message, eventIds);
          }}
          onError={() => show('Kunne ikke lagre. Prøv igjen.')}
        />
      )}
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}
