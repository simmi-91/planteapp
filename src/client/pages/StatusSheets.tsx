import { Archive, ArchiveRestore, Moon, Pencil, Sunrise, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { BottomSheet } from '../components';
import { useHandedness } from '../lib/hooks';
import { formatDate, usePlantStatus, type PlantDetail, type StatusAction } from '../lib/plants';

// Arkiv og dvale på plantesiden. Hver handling blir en milepæl i loggen og kan settes tilbake ved å slette den.

/** YYYY-MM-DD + dager */
function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const field = 'mt-1 block w-full rounded-2xl bg-bg px-3 py-2.5 text-base';

const actions: Record<StatusAction, { label: string; icon: LucideIcon; title: string; text: string; submit: string }> = {
  dormancy: {
    label: 'Sett i dvale',
    icon: Moon,
    title: 'Sett i dvale',
    text: 'Andre oppgaver tar pause. Du får «Vekk opp» på I dag på datoen.',
    submit: 'Sett i dvale',
  },
  wake: { label: 'Vekk opp', icon: Sunrise, title: 'Vekk opp', text: 'Planten blir aktiv igjen, og pleieplanen starter opp.', submit: 'Vekk opp' },
  archive: {
    label: 'Arkiver',
    icon: Archive,
    title: 'Arkiver planten',
    text: 'Planten forsvinner fra I dag og vises under Arkiverte. Loggen og bildene blir liggende.',
    submit: 'Arkiver',
  },
  unarchive: {
    label: 'Gjenopprett',
    icon: ArchiveRestore,
    title: 'Gjenopprett planten',
    text: 'Planten blir aktiv igjen med samme pleieplan.',
    submit: 'Gjenopprett',
  },
};

const available = ({ plant: p }: PlantDetail): StatusAction[] =>
  p.archivedAt ? ['unarchive'] : p.status === 'dvale' ? ['wake', 'archive'] : ['dormancy', 'archive'];

/** Knappene for arkiv og dvale, på tommelsiden */
export function StatusActions({ data }: { data: PlantDetail }) {
  const left = useHandedness() === 'left';
  const [open, setOpen] = useState<StatusAction | null>(null);
  return (
    <>
      <div className={`flex flex-wrap gap-2 ${left ? 'justify-start' : 'justify-end'}`}>
        <Link
          to={`/planter/${data.plant.id}/rediger`}
          className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface pr-4 pl-3 text-sm font-medium"
        >
          <Pencil size={18} aria-hidden /> Rediger
        </Link>
        {available(data).map((a) => {
          const { label, icon: Icon } = actions[a];
          return (
            <button key={a} onClick={() => setOpen(a)} className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface pr-4 pl-3 text-sm font-medium">
              <Icon size={18} aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
      {open && <StatusSheet data={data} action={open} onClose={() => setOpen(null)} />}
    </>
  );
}

const errorText = (e: unknown) => {
  try {
    const j = JSON.parse((e as Error).message) as { error?: unknown };
    if (typeof j.error === 'string') return j.error;
  } catch {
    // ikke JSON
  }
  return 'Kunne ikke lagre. Prøv igjen.';
};

function StatusSheet({ data, action, onClose }: { data: PlantDetail; action: StatusAction; onClose: () => void }) {
  const { plant: p, today, wakeSuggestion } = data;
  const left = useHandedness() === 'left';
  const mutation = usePlantStatus(p.id);
  const a = actions[action];
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [wakeUpOn, setWakeUpOn] = useState(wakeSuggestion ?? '');
  const tomorrow = addDays(today, 1);

  const validWake = !wakeUpOn || wakeUpOn >= tomorrow;
  const canSave = !!date && validWake && !mutation.isPending;

  function submit() {
    mutation.mutate(
      { action, date, note: note.trim() || null, ...(action === 'dormancy' && { wakeUpOn: wakeUpOn || null }) },
      { onSuccess: onClose },
    );
  }

  return (
    <BottomSheet title={`${a.title}: ${p.name}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) submit();
        }}
      >
        <h2 className="text-lg font-semibold">{a.title}</h2>
        <p className="text-sm text-subtle">{p.name}</p>
        <p className="mt-2 mb-4 text-sm">{a.text}</p>
        <div className="space-y-4">
          {action === 'dormancy' && (
            <label className="block text-sm font-medium">
              Vekk opp
              <input type="date" value={wakeUpOn} min={tomorrow} onChange={(e) => setWakeUpOn(e.target.value)} className={field} />
              <span className="mt-1 block font-normal text-subtle">
                {wakeSuggestion && wakeUpOn === wakeSuggestion
                  ? `Forslag fra årsplanen: ${formatDate(wakeSuggestion, today, 'month')}. Endre om du vil.`
                  : wakeUpOn
                    ? !validWake
                      ? 'Datoen må være frem i tid.'
                      : ''
                    : 'Uten dato må du vekke den selv.'}
              </span>
            </label>
          )}
          <label className="block text-sm font-medium">
            {action === 'dormancy' ? 'Gikk i dvale' : action === 'wake' ? 'Våknet' : action === 'archive' ? 'Arkivert' : 'Dato'}
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={field} />
          </label>
          <label className="block text-sm font-medium">
            Notat
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder={action === 'archive' ? 'F.eks. ferdig for sesongen' : undefined}
              className={`${field} resize-none placeholder:text-subtle`}
            />
          </label>
          {mutation.isError && <p className="text-sm text-alert">{errorText(mutation.error)}</p>}
        </div>
        <div className={`mt-5 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
          <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
            Avbryt
          </button>
          <button type="submit" disabled={!canSave} className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-50">
            {mutation.isPending ? 'Lagrer …' : a.submit}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
