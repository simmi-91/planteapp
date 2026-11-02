import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Moon, Sprout, Sunrise, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { ActionRow, BottomSheet } from '../components';
import { api } from '../lib/api';
import { formatDate } from '../lib/plants';
import type { DormancyKind, DormancySuggestion } from '../lib/tasks';

const MAX_ROWS = 3;
const INFO: Record<DormancyKind, { icon: LucideIcon; title: (name: string) => string; action: string }> = {
  dvale: { icon: Moon, title: (n) => `${n} går trolig i dvale`, action: 'Dvale …' },
  arkiver: { icon: Sprout, title: (n) => `${n}: sesongen er over`, action: 'Arkiver …' },
  vekk: { icon: Sunrise, title: (n) => `${n} kan vekkes`, action: 'Vekk opp' },
};

const field = 'mt-1 block w-full rounded-2xl bg-bg px-3 py-2.5 text-base';
const post = (path: string, body: unknown) => api<unknown>(path, { method: 'POST', body: JSON.stringify(body) });
const tomorrow = (today: string) => {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Svar fra GET /plants/:id/wake-suggestion (lest løst, feltene kan mangle) */
type WakeSuggestion = { date?: string | null; reason?: string | null; signs?: string | null; source?: 'årsplan' | 'ai' | 'regel' };
const SOURCE = { årsplan: 'fra planen', ai: 'fra AI', regel: 'standard' } as const;

/** Forslag om dvale, arkivering eller oppvåkning for planter ute. Aldri automatisk: brukeren bekrefter eller velger «Ikke ennå». */
export function DormancySuggestions({
  suggestions,
  today,
  showToast,
}: {
  suggestions?: DormancySuggestion[];
  today: string;
  showToast: (message: string) => void;
}) {
  const qc = useQueryClient();
  const [all, setAll] = useState(false);
  const [sheet, setSheet] = useState<DormancySuggestion | null>(null);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['tasks'] }), qc.invalidateQueries({ queryKey: ['plants'] })]);
  const failed = () => showToast('Kunne ikke lagre. Prøv igjen.');

  const dismiss = useMutation({
    mutationFn: (s: DormancySuggestion) => post('/dormancy-suggestions/dismiss', { plantId: s.plantId, kind: s.kind }),
    onSuccess: () => {
      showToast('Vi spør igjen om en uke');
      void refresh();
    },
    onError: failed,
  });
  const wake = useMutation({
    mutationFn: (s: DormancySuggestion) => post(`/plants/${s.plantId}/wake`, {}),
    onSuccess: (_r, s) => {
      showToast(`${s.plantName} er våknet`);
      void refresh();
    },
    onError: failed,
  });

  if (!suggestions?.length) return null;
  const busy = dismiss.isPending || wake.isPending;
  const shown = all ? suggestions : suggestions.slice(0, MAX_ROWS);

  return (
    <>
      <section aria-label="Forslag for planter ute" className="rounded-3xl bg-surface p-4">
        <h2 className="mb-2 font-semibold">
          Forslag for planter ute <span className="font-normal text-subtle">· {suggestions.length}</span>
        </h2>
        <ul className="space-y-3">
          {shown.map((s) => {
            const { icon: Icon, title, action } = INFO[s.kind];
            return (
              <li key={`${s.plantId}:${s.kind}`}>
                <ActionRow
                  actions={
                    <>
                      <button
                        disabled={busy}
                        onClick={() => (s.kind === 'vekk' ? wake.mutate(s) : setSheet(s))}
                        aria-label={title(s.plantName)}
                        className="min-h-10 rounded-full bg-primary px-3 text-sm font-medium whitespace-nowrap text-on-primary disabled:opacity-50"
                      >
                        {action}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => dismiss.mutate(s)}
                        aria-label={`Ikke ennå: ${title(s.plantName)}`}
                        title="Ikke ennå"
                        className="flex size-10 items-center justify-center rounded-full bg-muted disabled:opacity-50"
                      >
                        <X size={18} aria-hidden />
                      </button>
                    </>
                  }
                >
                  <p className="flex items-center gap-1.5 font-medium">
                    <Icon size={16} aria-hidden className="shrink-0" />
                    <span className="truncate">{s.plantName}</span>
                  </p>
                  <p className="truncate text-sm text-subtle" title={s.reason}>
                    {s.reason}
                  </p>
                </ActionRow>
              </li>
            );
          })}
        </ul>
        {suggestions.length > MAX_ROWS && (
          <button onClick={() => setAll((v) => !v)} className="mt-3 min-h-10 w-full rounded-full bg-muted text-sm font-medium">
            {all ? 'Vis færre' : `Vis alle (${suggestions.length})`}
          </button>
        )}
      </section>
      {sheet?.kind === 'dvale' && (
        <DormancySheet s={sheet} today={today} onClose={() => setSheet(null)} onDone={(msg) => { setSheet(null); showToast(msg); void refresh(); }} />
      )}
      {sheet?.kind === 'arkiver' && (
        <ArchiveSheet s={sheet} onClose={() => setSheet(null)} onDone={(msg) => { setSheet(null); showToast(msg); void refresh(); }} />
      )}
    </>
  );
}

function Buttons({ onClose, submit, pending, disabled }: { onClose: () => void; submit: string; pending: boolean; disabled?: boolean }) {
  return (
    <div className="mt-5 flex gap-2">
      <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
        Avbryt
      </button>
      <button type="submit" disabled={pending || disabled} className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-50">
        {pending ? 'Lagrer …' : submit}
      </button>
    </div>
  );
}

function DormancySheet({ s, today, onClose, onDone }: { s: DormancySuggestion; today: string; onClose: () => void; onDone: (msg: string) => void }) {
  const wake = useQuery({
    queryKey: ['wake-suggestion', s.plantId],
    queryFn: () => api<WakeSuggestion>(`/plants/${s.plantId}/wake-suggestion`),
    retry: false,
  });
  const [picked, setPicked] = useState<string | null>(null);
  const suggested = wake.data?.date ?? '';
  const wakeUpOn = picked ?? suggested;
  const min = tomorrow(today);
  const valid = !wakeUpOn || wakeUpOn >= min;
  const save = useMutation({
    mutationFn: () => post(`/plants/${s.plantId}/dormancy`, { wakeUpOn: wakeUpOn || null }),
    onSuccess: () => onDone(`${s.plantName} er satt i dvale`),
  });

  return (
    <BottomSheet title={`Sett i dvale: ${s.plantName}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !save.isPending) save.mutate();
        }}
      >
        <h2 className="text-lg font-semibold">Sett i dvale</h2>
        <p className="text-sm text-subtle">{s.plantName}</p>
        <p className="mt-2 text-sm">Andre oppgaver tar pause. Du får «Vekk opp» på I dag på datoen.</p>
        <div className="mt-4 space-y-4">
          {wake.isPending ? (
            <div className="h-20 animate-pulse rounded-2xl bg-muted" />
          ) : (
            <label className="block text-sm font-medium">
              Vekk opp
              <input type="date" value={wakeUpOn} min={min} onChange={(e) => setPicked(e.target.value)} className={field} />
              <span className="mt-1 block font-normal text-subtle">
                {!valid
                  ? 'Datoen må være frem i tid.'
                  : suggested && wakeUpOn === suggested
                    ? `Forslag${wake.data?.source ? ` (${SOURCE[wake.data.source]})` : ''}: ${formatDate(suggested, today)}.${wake.data?.reason ? ` ${wake.data.reason}` : ''}`
                    : wakeUpOn
                      ? ''
                      : 'Uten dato må du vekke den selv.'}
              </span>
            </label>
          )}
          {wake.data?.signs && (
            <p className="text-sm">
              <span className="font-medium">Se etter:</span> {wake.data.signs}
            </p>
          )}
          {save.isError && <p className="text-sm text-alert">Kunne ikke lagre. Prøv igjen.</p>}
        </div>
        <Buttons onClose={onClose} submit="Sett i dvale" pending={save.isPending} disabled={!valid || wake.isPending} />
      </form>
    </BottomSheet>
  );
}

function ArchiveSheet({ s, onClose, onDone }: { s: DormancySuggestion; onClose: () => void; onDone: (msg: string) => void }) {
  const save = useMutation({
    mutationFn: () => post(`/plants/${s.plantId}/archive`, { note: 'Sesongen er over' }),
    onSuccess: () => onDone(`${s.plantName} er arkivert`),
  });
  return (
    <BottomSheet title={`Arkiver: ${s.plantName}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!save.isPending) save.mutate();
        }}
      >
        <h2 className="text-lg font-semibold">Arkiver planten</h2>
        <p className="text-sm text-subtle">{s.plantName}</p>
        <p className="mt-2 text-sm">Planten forsvinner fra I dag og vises under Arkiverte. Loggen og bildene blir liggende. Du kan gjenopprette den senere.</p>
        {save.isError && <p className="mt-3 text-sm text-alert">Kunne ikke lagre. Prøv igjen.</p>}
        <Buttons onClose={onClose} submit="Arkiver" pending={save.isPending} />
      </form>
    </BottomSheet>
  );
}
