import { Check, FlaskConical, Droplets } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet, HandedRow } from '../components';
import { Swipeable } from './Swipeable';
import { useLongPress } from '../lib/useLongPress';
import { daysBetween, useFertilizers, type DueTask } from '../lib/tasks';
import type { PotGroup } from '../lib/wateringCan';

/** Chip øverst på I dag: slår vannkanne-modus av/på og velger gjødselen i kanna */
export function WateringCanChip({ fertilizerId, onChange }: { fertilizerId: string | null; onChange: (id: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const fertilizers = useFertilizers(true);
  // Flytende først, så den vanlige kanna-gjødselen ligger øverst
  const options = [...(fertilizers.data ?? [])].sort(
    (a, b) => Number(b.type === 'flytende') - Number(a.type === 'flytende') || a.name.localeCompare(b.name, 'nb'),
  );
  const current = options.find((f) => f.id === fertilizerId);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-pressed={!!current}
        className={`flex min-h-9 max-w-full items-center gap-1.5 rounded-full px-3 text-sm ${current ? 'bg-primary font-medium text-on-primary' : 'bg-surface'}`}
      >
        <Droplets size={14} aria-hidden className="shrink-0" />
        <span className="truncate">Vannkanne: {current ? current.name : 'av'}</span>
      </button>
      {open && (
        <BottomSheet title="Vannkanne" onClose={() => setOpen(false)}>
          <h2 className="text-lg font-semibold">Vannkanne</h2>
          <p className="mb-3 text-sm text-subtle">
            Når du krysser av vanning, gjødsles planten også med dette (hvis gjødsling forfaller innen 3 dager). Slås av i morgen.
          </p>
          <ul className="space-y-1">
            {options.map((f) => (
              <li key={f.id}>
                <button
                  onClick={() => {
                    onChange(f.id);
                    setOpen(false);
                  }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center">{f.id === fertilizerId && <Check size={18} aria-hidden />}</span>
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="shrink-0 text-xs text-subtle">{f.type}</span>
                </button>
              </li>
            ))}
            {fertilizers.isSuccess && options.length === 0 && <li className="px-3 py-2 text-sm text-subtle">Ingen gjødsel er lagt inn ennå.</li>}
          </ul>
          <button
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
            className="mt-3 min-h-12 w-full rounded-full bg-muted font-medium"
          >
            Slå av vannkanne
          </button>
        </BottomSheet>
      )}
    </>
  );
}

/** Lite gjødselikon ved en vanning som også gir gjødsling */
export function FertilizeBadge() {
  return (
    <span title="Gjødsles også" className="flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 text-xs">
      <FlaskConical size={12} aria-hidden />
      <span className="sr-only">Gjødsles også</span>
    </span>
  );
}

/** Én gjødslingsrad for alle planter som deler potte. Kort trykk fullfører alle, langt trykk åpner arket. */
export function PotRow({
  group,
  today,
  onDone,
  onMore,
}: {
  group: PotGroup;
  today: string;
  onDone: (g: PotGroup) => void;
  onMore: (g: PotGroup) => void;
}) {
  const plants = new Set(group.tasks.map((t) => t.plantId)).size;
  const late = Math.max(...group.tasks.map((t: DueTask) => daysBetween(t.due, today)));
  const press = useLongPress(
    () => onDone(group),
    () => onMore(group),
  );
  const names = [...new Set(group.tasks.map((t) => t.plantName))].join(', ');

  return (
    <Swipeable onComplete={() => onDone(group)}>
    <HandedRow
      actions={
        <button
          {...press}
          aria-label={`Fullfør gjødsling av ${plants} planter i ${group.potName}. Hold inne for flere valg.`}
          className="flex size-11 touch-manipulation items-center justify-center rounded-full border-2 border-primary select-none [-webkit-touch-callout:none] active:bg-muted"
        >
          <Check size={20} aria-hidden />
        </button>
      }
    >
      <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
        <FlaskConical size={14} aria-hidden className="shrink-0" />
        <span className="truncate">
          {group.potName} · {plants} planter · Gjødsling
        </span>
        {late > 0 && <span className="shrink-0 rounded-full bg-alert-bg px-2 text-xs font-medium whitespace-nowrap text-alert">{late} d sent</span>}
      </p>
      <p className="truncate text-xs text-subtle">{names}</p>
    </HandedRow>
    </Swipeable>
  );
}
