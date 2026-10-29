import { LoaderCircle, MapPin } from 'lucide-react';
import { useCallback, useState } from 'react';
import { BottomSheet, HandedRow, Toast, type ToastData } from '../components';
import { api } from '../lib/api';
import { useHandedness } from '../lib/hooks';
import { errorText } from '../lib/plantEdit';
import { useCreateMilestone, useDeleteEvent, type PlantDetail } from '../lib/plants';

// «Hvor kan den stå?» på plantesiden: Gemini rangerer sonene (server: routes/placement.ts).
// «Flytt hit» lager milepælen Flyttet, som kan angres fra toasten.

type Fit = 'god' | 'ok' | 'dårlig';
type Placement = { zones: { zoneId: string; zoneName: string; locationName: string; fit: Fit; reason: string }[]; note: string | null };

const FIT: Record<Fit, { label: string; className: string }> = {
  god: { label: 'God', className: 'bg-primary text-on-primary' },
  ok: { label: 'Ok', className: 'bg-accent' },
  dårlig: { label: 'Dårlig', className: 'bg-alert-bg text-alert' },
};

export function PlacementButton({ data }: { data: PlantDetail }) {
  const left = useHandedness() === 'left';
  const p = data.plant;
  const [open, setOpen] = useState(false);
  // Svaret beholdes mens siden er åpen, så arket ikke spør Gemini på nytt hver gang
  const [result, setResult] = useState<Placement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const create = useCreateMilestone(p.id);
  const undo = useDeleteEvent(p.id);

  async function ask() {
    setLoading(true);
    setError(null);
    try {
      setResult(await api<Placement>(`/plants/${encodeURIComponent(p.id)}/placement`, { method: 'POST' }));
    } catch (err) {
      setError(errorText(err, 'Klarte ikke å spørre AI. Sjekk nettet og prøv igjen.'));
    } finally {
      setLoading(false);
    }
  }

  function openSheet() {
    setOpen(true);
    if (!result && !loading) ask();
  }

  function move(z: Placement['zones'][number]) {
    create.mutate(
      { type: 'flyttet', occurredOn: data.today, datePrecision: 'day', set: { zoneId: z.zoneId } },
      {
        onSuccess: ({ eventId }) => {
          setOpen(false);
          setToast({
            id: Date.now(),
            message: `Flyttet til ${z.zoneName} (${z.locationName})`,
            onUndo: () =>
              undo.mutate(
                { id: eventId, restore: true },
                { onError: () => setToast({ id: Date.now(), message: 'Kunne ikke angre. Prøv igjen.' }) },
              ),
          });
        },
        onError: (err) => setError(errorText(err, 'Klarte ikke å flytte planten.')),
      },
    );
  }

  return (
    <>
      <div className={`flex ${left ? 'justify-start' : 'justify-end'}`}>
        <button onClick={openSheet} className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface pr-4 pl-3 text-sm font-medium">
          <MapPin size={18} aria-hidden />
          Hvor kan den stå?
        </button>
      </div>
      <Toast toast={toast} onClose={closeToast} />

      {open && (
        <BottomSheet title="Hvor kan den stå?" onClose={() => setOpen(false)}>
          <h2 className="text-lg font-semibold">Hvor kan {p.name} stå?</h2>
          <p className="mb-3 text-sm text-subtle">AI vurderer sonene dine ut fra lys, temperatur, luftfuktighet, ute/inne og regn.</p>

          {loading && (
            <p role="status" className="flex items-center gap-2 py-2 text-sm text-subtle">
              <LoaderCircle size={18} aria-hidden className="animate-spin" /> Vurderer sonene …
            </p>
          )}
          {error && (
            <p role="alert" className="mb-3 rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
              {error}
            </p>
          )}

          {result && !loading && (
            <>
              <ul className="space-y-2">
                {result.zones.map((z) => {
                  const current = z.zoneId === p.zoneId;
                  return (
                    <li key={z.zoneId} className={`rounded-2xl p-3 ${current ? 'bg-accent' : 'bg-bg'}`}>
                      <HandedRow
                        actions={
                          current ? (
                            <span className="rounded-full bg-surface px-3 py-1 text-xs font-medium">Står her</span>
                          ) : (
                            <button
                              onClick={() => move(z)}
                              disabled={create.isPending || !!p.archivedAt}
                              className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
                            >
                              Flytt hit
                            </button>
                          )
                        }
                      >
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${FIT[z.fit].className}`}>{FIT[z.fit].label}</span>
                          <span className="font-semibold break-words">{z.zoneName}</span>
                        </p>
                        <p className="text-xs text-subtle">{z.locationName}</p>
                        <p className="mt-1 text-sm">{z.reason}</p>
                      </HandedRow>
                    </li>
                  );
                })}
              </ul>
              {result.note && <p className="mt-3 text-sm">{result.note}</p>}
            </>
          )}

          <div className={`mt-4 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
            <button onClick={() => setOpen(false)} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
              Lukk
            </button>
            {(result || error) && (
              <button onClick={ask} disabled={loading} className="min-h-12 flex-1 rounded-full bg-muted font-medium disabled:opacity-60">
                Spør på nytt
              </button>
            )}
          </div>
        </BottomSheet>
      )}
    </>
  );
}
