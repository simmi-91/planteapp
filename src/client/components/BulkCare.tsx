import { useQueryClient } from '@tanstack/react-query';
import { Check, Leaf } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../components';
import { bulkCare, type BulkType } from '../lib/bulk';
import { useHandedness } from '../lib/hooks';
import { useFertilizers } from '../lib/tasks';

export type PickPlant = { id: string; name: string; sub?: string | null; photoId: string | null };

/** Plantrad i valgmodus: hele raden er en avkrysning */
export function PlantPickRow({ plant, checked, onToggle }: { plant: PickPlant; checked: boolean; onToggle: () => void }) {
  const left = useHandedness() === 'left';
  return (
    <button
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl p-2 text-left active:bg-muted ${left ? 'flex-row-reverse' : ''}`}
    >
      <span className="flex min-w-0 flex-1 items-center gap-3">
        {plant.photoId ? (
          <img src={`/api/photos/${plant.photoId}/128`} alt="" loading="lazy" className="size-10 shrink-0 rounded-full bg-muted object-cover" />
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
            <Leaf size={18} aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate font-medium">{plant.name}</span>
          {plant.sub && <span className="block truncate text-sm text-subtle">{plant.sub}</span>}
        </span>
      </span>
      <span
        aria-hidden
        className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-primary ${checked ? 'bg-primary text-on-primary' : ''}`}
      >
        {checked && <Check size={16} />}
      </span>
    </button>
  );
}

/** «Velg alle i rommet» / «Fjern valgte» for én gruppe */
export function RoomPick({ ids, selected, onChange }: { ids: string[]; selected: Set<string>; onChange: (next: Set<string>) => void }) {
  const all = ids.every((id) => selected.has(id));
  return (
    <button
      onClick={() => {
        const next = new Set(selected);
        ids.forEach((id) => (all ? next.delete(id) : next.add(id)));
        onChange(next);
      }}
      className="min-h-9 rounded-full bg-muted px-3 text-sm"
    >
      {all ? 'Fjern valgte' : 'Velg alle i rommet'}
    </button>
  );
}

/** Fast linje over bunnmenyen i valgmodus */
export function BulkBar({ count, onCancel, onNext }: { count: number; onCancel: () => void; onNext: () => void }) {
  const left = useHandedness() === 'left';
  return (
    <div className="fixed inset-x-0 z-20 bottom-[calc(4.75rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-xl px-4">
        <div className={`flex items-center gap-2 rounded-full bg-surface p-2 shadow-lg ${left ? 'flex-row-reverse' : ''}`}>
          <span className="min-w-0 flex-1 truncate px-3 text-sm">{count === 0 ? 'Velg planter' : `${count} ${count === 1 ? 'plante' : 'planter'} valgt`}</span>
          <button onClick={onCancel} className="min-h-11 shrink-0 rounded-full bg-muted px-4 text-sm font-medium">
            Avbryt
          </button>
          <button
            onClick={onNext}
            disabled={count === 0}
            className="min-h-11 shrink-0 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-40"
          >
            Registrer stell
          </button>
        </div>
      </div>
    </div>
  );
}

const TYPES: [BulkType, string][] = [
  ['vanning', 'Vanning'],
  ['gjødsling', 'Gjødsling'],
  ['dusjing', 'Dusjing'],
  ['egen', 'Annet (egen tekst)'],
];

/** Ark for masseregistrering: stell og dato for alle valgte planter */
export function BulkSheet({
  plantIds,
  today,
  onClose,
  onDone,
  onError,
}: {
  plantIds: string[];
  today: string;
  onClose: () => void;
  onDone: (eventIds: string[], message: string) => void;
  onError: () => void;
}) {
  const qc = useQueryClient();
  const left = useHandedness() === 'left';
  const [type, setType] = useState<BulkType>('vanning');
  const [label, setLabel] = useState('');
  const [date, setDate] = useState(today);
  // '' = standardgjødsel, 'none' = ingen
  const [fertilizer, setFertilizer] = useState('');
  const [busy, setBusy] = useState(false);
  const fertilizers = useFertilizers(type === 'gjødsling');
  const field = 'mt-1 block w-full rounded-2xl bg-bg px-3 py-2.5 text-base';
  const n = plantIds.length;
  const valid = type !== 'egen' || label.trim().length > 0;

  function submit() {
    setBusy(true);
    bulkCare(qc, {
      plantIds,
      taskType: type,
      occurredOn: date || today,
      ...(type === 'egen' && { customLabel: label.trim() }),
      ...(type === 'gjødsling' && fertilizer && { fertilizerId: fertilizer === 'none' ? null : fertilizer }),
    })
      .then(({ eventIds }) => {
        const what = type === 'egen' ? label.trim() : TYPES.find(([t]) => t === type)![1];
        onDone(eventIds, `${what} registrert for ${n} ${n === 1 ? 'plante' : 'planter'}`);
      })
      .catch(() => {
        setBusy(false);
        onError();
      });
  }

  return (
    <BottomSheet title="Registrer stell" onClose={onClose}>
      <h2 className="text-lg font-semibold">Registrer stell</h2>
      <p className="mb-4 text-sm text-subtle">
        {n} {n === 1 ? 'plante' : 'planter'} valgt
      </p>
      <div className="space-y-3">
        <label className="block text-sm font-medium">
          Stell
          <select value={type} onChange={(e) => setType(e.target.value as BulkType)} className={field}>
            {TYPES.map(([t, l]) => (
              <option key={t} value={t}>
                {l}
              </option>
            ))}
          </select>
        </label>
        {type === 'egen' && (
          <label className="block text-sm font-medium">
            Tekst
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} className={field} />
          </label>
        )}
        {type === 'gjødsling' && (
          <label className="block text-sm font-medium">
            Gjødsel
            <select value={fertilizer} onChange={(e) => setFertilizer(e.target.value)} className={field}>
              <option value="">Standardgjødsel</option>
              {fertilizers.data?.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
              <option value="none">Ingen</option>
            </select>
          </label>
        )}
        <label className="block text-sm font-medium">
          Dato
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={field} />
        </label>
      </div>
      <div className={`mt-5 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
        <button onClick={onClose} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
          Avbryt
        </button>
        <button
          onClick={submit}
          disabled={busy || !valid}
          className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-40"
        >
          Registrer for {n}
        </button>
      </div>
    </BottomSheet>
  );
}
