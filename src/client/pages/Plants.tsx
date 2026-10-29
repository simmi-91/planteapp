import { Droplets, FlaskConical, Leaf, Plus, Search } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BulkBar, BulkSheet, PlantPickRow, RoomPick } from '../components/BulkCare';
import { Toast, type ToastData } from '../components';
import { undoBulk } from '../lib/bulk';
import { ago, formatDate, usePlants, type PlantListItem } from '../lib/plants';
import { daysBetween, localToday } from '../lib/tasks';

type Status = 'aktive' | 'dvale' | 'arkiverte';

const statuses: [Status, string][] = [
  ['aktive', 'Aktive'],
  ['dvale', 'Dvale'],
  ['arkiverte', 'Arkiverte'],
];

const statusOf = (p: PlantListItem): Status => (p.archivedAt ? 'arkiverte' : p.status === 'dvale' ? 'dvale' : 'aktive');

const norm = (s: string) => s.toLocaleLowerCase('nb').normalize('NFKD');

const NO_ROOM = 'Uten rom';

export function PlantsPage() {
  const plants = usePlants();
  // Filtrene ligger i URL-en, så de er der fortsatt når man går tilbake fra en plante
  const [params, setParams] = useSearchParams();
  const status = (statuses.find(([s]) => s === params.get('status'))?.[0] ?? 'aktive') as Status;
  const room = params.get('rom');
  const q = params.get('q') ?? '';
  const today = localToday();
  const qc = useQueryClient();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(new Set<string>());
  const [sheet, setSheet] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const say = (message: string, onUndo?: () => Promise<void>) =>
    setToast({ id: Date.now(), message, onUndo: onUndo && (() => void onUndo().catch(() => say('Kunne ikke angre. Prøv igjen.'))) });
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const set = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const all = plants.data ?? [];
  const inStatus = all.filter((p) => statusOf(p) === status);
  // Serveren sorterer etter rom og navn, så rekkefølgen her følger med
  const rooms = [...new Set(inStatus.map((p) => p.locationName ?? NO_ROOM))];
  const needle = norm(q.trim());
  const shown = inStatus.filter(
    (p) =>
      (!room || (p.locationName ?? NO_ROOM) === room) &&
      (!needle || [p.name, p.commonName, p.latinName].some((s) => s && norm(s).includes(needle))),
  );
  const groups = new Map<string, PlantListItem[]>();
  for (const p of shown) {
    const k = p.locationName ?? NO_ROOM;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-3xl font-bold">Mine planter</h1>
        <Link to="/planter/ny" className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary">
          <Plus size={18} aria-hidden /> Ny plante
        </Link>
        {status === 'aktive' && (
          <button
            onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
            aria-pressed={selecting}
            className={`mt-2 ml-2 min-h-11 rounded-full px-4 text-sm ${selecting ? 'bg-primary font-semibold text-on-primary' : 'bg-surface'}`}
          >
            Velg flere
          </button>
        )}
        {plants.data && (
          <p className="mt-1 text-subtle">
            {inStatus.length} {status === 'aktive' ? 'aktive' : status === 'dvale' ? 'i dvale' : 'arkiverte'}
          </p>
        )}
      </div>

      <div className="sticky top-0 z-10 -mx-4 space-y-2 bg-bg px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <label className="flex items-center gap-2 rounded-full bg-surface px-4">
          <Search size={18} aria-hidden className="shrink-0 text-subtle" />
          <span className="sr-only">Søk</span>
          <input
            type="search"
            value={q}
            onChange={(e) => set('q', e.target.value)}
            placeholder="Søk på navn eller latinsk navn"
            className="min-h-11 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-subtle"
          />
        </label>
        <div className="flex rounded-full bg-muted p-1" role="group" aria-label="Status">
          {statuses.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={status === id}
              onClick={() => setParams((prev) => {
                const next = new URLSearchParams(prev);
                if (id === 'aktive') next.delete('status');
                else next.set('status', id);
                next.delete('rom');
                return next;
              }, { replace: true })}
              className={`flex-1 rounded-full py-2 text-sm font-medium ${status === id ? 'bg-primary text-on-primary' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
        {rooms.length > 1 && (
          <nav aria-label="Filtrer på rom" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
            {[null, ...rooms].map((r) => (
              <button
                key={r ?? ''}
                onClick={() => set('rom', r)}
                aria-pressed={room === r}
                className={`min-h-9 shrink-0 rounded-full px-3 text-sm whitespace-nowrap ${
                  room === r ? 'bg-primary font-medium text-on-primary' : 'bg-surface'
                }`}
              >
                {r ?? 'Alle rom'}
              </button>
            ))}
          </nav>
        )}
      </div>

      {plants.isPending ? (
        <>
          <div className="h-40 animate-pulse rounded-3xl bg-surface" />
          <div className="h-24 animate-pulse rounded-3xl bg-surface" />
        </>
      ) : plants.isError ? (
        <div className="rounded-3xl bg-alert-bg p-4 text-alert">
          <p>Kunne ikke hente plantene.</p>
          <button onClick={() => plants.refetch()} className="mt-2 rounded-full bg-surface px-4 py-2 text-sm">
            Prøv igjen
          </button>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-3xl bg-surface p-6 text-center text-subtle">
          {q ? `Ingen planter passer «${q}».` : status === 'aktive' ? 'Ingen planter ennå.' : `Ingen ${status === 'dvale' ? 'planter i dvale' : 'arkiverte planter'}.`}
        </p>
      ) : (
        [...groups].map(([name, list]) => (
          <div key={name} className="rounded-3xl bg-surface p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">
                {name} <span className="font-normal text-subtle">· {list.length}</span>
              </h2>
              {selecting && <RoomPick ids={list.map((p) => p.id)} selected={selected} onChange={setSelected} />}
            </div>
            <ul className="-mx-2">
              {list.map((p) => (
                <li key={p.id}>
                  {selecting ? (
                    <PlantPickRow
                      plant={{ id: p.id, name: p.name, sub: p.zoneName, photoId: p.photoId }}
                      checked={selected.has(p.id)}
                      onToggle={() => toggle(p.id)}
                    />
                  ) : (
                    <PlantRow plant={p} today={today} />
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      {selecting && (
        <>
          <div className="h-16" aria-hidden />
          <BulkBar count={selected.size} onCancel={stopSelecting} onNext={() => setSheet(true)} />
        </>
      )}
      {sheet && (
        <BulkSheet
          plantIds={[...selected]}
          today={today}
          onClose={() => setSheet(false)}
          onError={() => say('Kunne ikke lagre. Prøv igjen.')}
          onDone={(eventIds, message) => {
            setSheet(false);
            stopSelecting();
            say(message, () => undoBulk(qc, eventIds));
          }}
        />
      )}
      <Toast toast={toast} onClose={closeToast} />
    </section>
  );
}

function PlantRow({ plant: p, today }: { plant: PlantListItem; today: string }) {
  // Rommet står i overskriften på kortet
  const sub = p.zoneName;
  const care = [
    { icon: Droplets, label: 'Vannet', date: p.lastDone.vanning },
    { icon: FlaskConical, label: 'Gjødslet', date: p.lastDone.gjødsling },
  ].filter((c) => c.date);

  return (
    <Link to={`/planter/${p.id}`} className="flex items-center gap-3 rounded-2xl p-2 active:bg-muted">
      {p.photoId ? (
        <img src={`/api/photos/${p.photoId}/128`} alt="" loading="lazy" className="size-12 shrink-0 rounded-full bg-muted object-cover" />
      ) : (
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted">
          <Leaf size={20} aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{p.name}</p>
        {sub && <p className="truncate text-sm text-subtle">{sub}</p>}
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-subtle">
          {p.archivedAt ? (
            <span>Arkivert {formatDate(p.archivedAt, today)}</span>
          ) : (
            <>
              {p.status === 'dvale' && (
                <span className="rounded-full bg-muted px-2 text-primary">Dvale{p.wakeUpOn && ` til ${formatDate(p.wakeUpOn, today)}`}</span>
              )}
              {p.onVacation && <span className="rounded-full bg-muted px-2 text-primary">Ferie</span>}
            </>
          )}
          {care.map(({ icon: Icon, label, date }) => {
            const text = ago(daysBetween(date!, today));
            return (
              <span key={label} className="flex items-center gap-1" aria-label={`${label} ${text}`}>
                <Icon size={12} aria-hidden />
                {text}
              </span>
            );
          })}
        </p>
      </div>
    </Link>
  );
}
