import { AlarmClock, Check, Leaf } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { HandedRow, Toast, type ToastData } from '../components';
import { DoneSheet, taskLabel } from '../components/DoneSheet';
import { DormancySuggestions } from '../components/DormancySuggestions';
import { SkipSuggestions } from '../components/SkipSuggestions';
import { GatherSuggestion } from '../components/GatherSuggestion';
import { HeatBanner } from '../components/HeatBanner';
import { NetatmoStaleNotice } from '../components/NetatmoStaleNotice';
import { PhotoViewer } from '../components/PhotoViewer';
import { VacationBanner } from '../components/VacationBanner';
import { WeatherCard } from '../components/WeatherCard';
import type { Gather } from '../../shared/gather';
import { LearnPrompt, type LearnQuestion } from '../components/LearnPrompt';
import { BulkToday } from '../components/BulkToday';
import { Swipeable } from '../components/Swipeable';
import { FertilizeBadge, PotRow, WateringCanChip } from '../components/WateringCan';
import { taskTypes } from '../lib/taskTypes';
import { useLongPress } from '../lib/useLongPress';
import { partnerTask, splitPotFertilizing, useWateringCan, type PotGroup } from '../lib/wateringCan';
import {
  capitalize,
  daysBetween,
  localToday,
  relativeDay,
  undoEvents,
  undoSnooze,
  useCompleteTasks,
  useSnoozeTasks,
  useTasks,
  type DoneItem,
  type DueTask,
  type Outcome,
  type TaskType,
} from '../lib/tasks';

function greeting(hour: number) {
  if (hour < 10) return 'God morgen';
  if (hour < 17) return 'God dag';
  return 'God kveld';
}

/** Grupperer i den rekkefølgen nøklene først dukker opp. */
function groupBy(tasks: DueTask[], key: (t: DueTask) => string) {
  const groups = new Map<string, DueTask[]>();
  for (const t of tasks) {
    const k = key(t);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups];
}

const roomId = (room: string) => `rom-${encodeURIComponent(room)}`;

/** Rommet som ligger øverst på skjermen, rett under den faste romvelgeren */
function useActiveRoom(roomsKey: string) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!roomsKey) return;
    const cards = [...document.querySelectorAll<HTMLElement>('[data-room]')];
    const visible = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set((e.target as HTMLElement).dataset.room!, e.isIntersecting);
        const first = cards.find((c) => visible.get(c.dataset.room!));
        if (first) setActive(first.dataset.room!);
      },
      // Et smalt bånd like under den faste toppen
      { rootMargin: '-140px 0px -55% 0px' },
    );
    cards.forEach((c) => observer.observe(c));
    return () => observer.disconnect();
  }, [roomsKey]);
  return active;
}

const typeOrder = Object.keys(taskTypes) as TaskType[];

const FILTER_KEY = 'planteapp.today.filter';

/** Typefilteret på I dag («bare vanning»). Huskes på enheten resten av dagen. */
function useTypeFilter(today: string) {
  const [filter, setFilter] = useState<{ date: string; type: TaskType } | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(FILTER_KEY) ?? 'null');
    } catch {
      return null;
    }
  });
  const choose = (type: TaskType | null) => {
    const next = type && { date: today, type };
    setFilter(next);
    try {
      localStorage.setItem(FILTER_KEY, JSON.stringify(next));
    } catch {
      // uten lagring gjelder filteret bare så lenge siden er åpen
    }
  };
  return [filter?.date === today ? filter.type : null, choose] as const;
}

/** Én gruppe per plante, sortert etter sone og navn så rekkefølgen er fast mens man går runden */
function byPlant(tasks: DueTask[]) {
  return groupBy(tasks, (t) => t.plantId)
    .map(([, list]) => list.sort((a, b) => typeOrder.indexOf(a.taskType) - typeOrder.indexOf(b.taskType)))
    .sort(
      (a, b) =>
        (a[0].zoneName ?? '').localeCompare(b[0].zoneName ?? '', 'nb') || a[0].plantName.localeCompare(b[0].plantName, 'nb'),
    );
}

export function TodayPage() {
  const tasks = useTasks();
  const complete = useCompleteTasks();
  const snooze = useSnoozeTasks();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'today' | 'upcoming'>('today');
  const [sheet, setSheet] = useState<{ task: DueTask; group?: DueTask[] } | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);
  const closeToast = useCallback(() => setToast(null), []);
  const [learn, setLearn] = useState<LearnQuestion | null>(null);
  const closeLearn = useCallback(() => setLearn(null), []);
  // Læring fra «Er jorden fortsatt fuktig?»: forrige faktor per oppgave, så Angre på utsettet tar den med
  const learnedBefore = useRef(new Map<string, number>());

  const showToast = (message: string, onUndo?: () => Promise<void>) =>
    setToast({
      id: ++toastId.current,
      message,
      onUndo: onUndo && (() => void onUndo().catch(() => showToast('Kunne ikke angre. Prøv igjen.'))),
    });
  const failed = () => showToast('Kunne ikke lagre. Prøv igjen.');

  const today = tasks.data?.today ?? localToday();
  const all = tasks.data?.tasks ?? [];
  const allToday = all.filter((t) => t.due <= today);
  const [typeFilter, setTypeFilter] = useTypeFilter(today);
  const dueToday = typeFilter ? allToday.filter((t) => t.taskType === typeFilter) : allToday;
  // Typene som finnes i dag, pluss den valgte selv når alt av den er gjort
  const filterTypes = typeOrder.filter((type) => type === typeFilter || allToday.some((t) => t.taskType === type));
  const upcoming = all.filter((t) => t.due > today).sort((a, b) => a.due.localeCompare(b.due));
  // Fast rekkefølge, så rommene ikke bytter plass når oppgaver krysses av
  const rooms = groupBy(dueToday, (t) => t.locationName ?? 'Uten rom').sort(([a], [b]) =>
    a === 'Uten rom' ? 1 : b === 'Uten rom' ? -1 : a.localeCompare(b, 'nb'),
  );
  const [bulk, setBulk] = useState(false);
  const [can, setCan] = useWateringCan(today);
  // Vannkanne på: vanning gir også gjødsling for planter med gjødsling forfalt eller innen 3 dager
  const canFertilizer = (t: DueTask) => (can && t.taskType === 'vanning' ? partnerTask(all, t, 'gjødsling', today, 3) : undefined);
  const activeRoom = useActiveRoom(tab === 'today' ? rooms.map(([room]) => room).join('|') : '');

  function done(items: DoneItem[], tasksDone: DueTask[], outcome: Outcome = 'utført', message?: string) {
    complete.mutate(
      { items, outcome },
      {
        onSuccess: ({ eventIds }) => {
          const verb = outcome === 'utført' ? 'registrert' : 'hoppet over';
          const what = message ?? (tasksDone.length === 1 ? taskLabel(tasksDone[0]) : `${tasksDone.length} oppgaver`);
          showToast(message ? what : `${what} ${verb}`, () => {
            setLearn(null);
            return undoEvents(qc, eventIds);
          });
          // Vannet minst 2 dager før fristen: spør om jorden var tørr (lærer intervallet)
          const t = tasksDone[0];
          if (outcome === 'utført' && t.taskType === 'vanning' && tasksDone.every((x) => x.plantId === t.plantId)) {
            if (daysBetween(items[0].occurredOn ?? today, t.due) >= 2) {
              setLearn({ id: Date.now(), kind: 'dry', scheduleId: t.scheduleId, plantName: t.plantName, eventId: eventIds[0] });
            }
          }
        },
        onError: failed,
      },
    );
  }

  function postpone(t: DueTask) {
    snooze.mutate(
      { scheduleIds: [t.scheduleId] },
      {
        onSuccess: ({ until, previous }) => {
          showToast(`Utsatt til ${relativeDay(until, today, false)}`, () => {
            setLearn(null);
            const before = learnedBefore.current;
            return undoSnooze(
              qc,
              previous.map((p) => (before.has(p.scheduleId) ? { ...p, learnedFactor: before.get(p.scheduleId) } : p)),
            );
          });
          learnedBefore.current.delete(t.scheduleId);
          if (t.taskType === 'vanning') setLearn({ id: Date.now(), kind: 'moist', scheduleId: t.scheduleId, plantName: t.plantName });
        },
        onError: failed,
      },
    );
  }

  function gather(g: Gather) {
    snooze.mutate(
      { scheduleIds: g.scheduleIds, until: g.target },
      {
        onSuccess: ({ until, previous }) =>
          showToast(`${g.scheduleIds.length} ${g.taskType} samlet til ${relativeDay(until, today, false)}`, () => undoSnooze(qc, previous)),
        onError: failed,
      },
    );
  }

  const rowProps = {
    today,
    onDone: (t: DueTask) => {
      const fert = canFertilizer(t);
      if (!fert) return done([{ scheduleId: t.scheduleId }], [t]);
      done([{ scheduleId: t.scheduleId }, { scheduleId: fert.scheduleId, fertilizerId: can }], [t, fert], 'utført', 'Vanning og gjødsling registrert');
    },
    onMore: (task: DueTask) => setSheet({ task }),
    canFertilizer,
  };

  const donePot = (g: PotGroup) =>
    done(g.tasks.map((t) => ({ scheduleId: t.scheduleId })), g.tasks, 'utført', `Gjødsling av ${new Set(g.tasks.map((t) => t.plantId)).size} planter registrert`);

  const count = allToday.length;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">{greeting(new Date().getHours())}</h1>
        {tasks.data && (
          <p className="mt-1 text-subtle">
            {count === 0 ? 'Ingen oppgaver i dag' : `Du har ${count} ${count === 1 ? 'oppgave' : 'oppgaver'} i dag`}
          </p>
        )}
      </div>

      <WeatherCard today={today} showToast={showToast} />
      {tab === 'today' && (
        <div className="flex flex-wrap gap-2">
          <WateringCanChip fertilizerId={can} onChange={setCan} />
          {dueToday.length > 0 && (
            <button onClick={() => setBulk((b) => !b)} aria-pressed={bulk} className={`min-h-9 rounded-full px-3 text-sm ${bulk ? 'bg-primary font-medium text-on-primary' : 'bg-surface'}`}>
              Velg flere
            </button>
          )}
        </div>
      )}
      {tab === 'today' && (filterTypes.length > 1 || typeFilter) && (
        <div role="radiogroup" aria-label="Vis oppgaver" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {[null, ...filterTypes].map((type) => {
            const n = type ? allToday.filter((t) => t.taskType === type).length : allToday.length;
            const on = type === typeFilter;
            return (
              <button
                key={type ?? 'alle'}
                role="radio"
                aria-checked={on}
                onClick={() => setTypeFilter(type)}
                className={`min-h-9 shrink-0 rounded-full px-3 text-sm whitespace-nowrap ${on ? 'bg-primary font-medium text-on-primary' : 'bg-surface'}`}
              >
                {type ? taskTypes[type].label : 'Alle'} <span className="opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Fanene og romvelgeren blir stående øverst mens man scroller */}
      <div className="sticky top-0 z-10 -mx-4 space-y-2 bg-bg px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <div className="flex rounded-full bg-muted p-1" role="tablist" aria-label="Oppgaver">
          {(
            [
              ['today', 'I dag'],
              ['upcoming', 'Kommende'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              id={`tab-${id}`}
              role="tab"
              aria-selected={tab === id}
              aria-controls="tab-panel"
              onClick={() => setTab(id)}
              className={`flex-1 rounded-full py-2 text-sm font-medium ${tab === id ? 'bg-primary text-on-primary' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'today' && !bulk && rooms.length > 1 && (
          <nav aria-label="Gå til rom" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
            {rooms.map(([room, list]) => (
              <button
                key={room}
                onClick={() => document.getElementById(roomId(room))?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                aria-current={activeRoom === room ? 'true' : undefined}
                className={`min-h-9 shrink-0 rounded-full px-3 text-sm whitespace-nowrap ${
                  activeRoom === room ? 'bg-primary font-medium text-on-primary' : 'bg-surface'
                }`}
              >
                {room} <span className="opacity-70">{new Set(list.map((t) => t.plantId)).size}</span>
              </button>
            ))}
          </nav>
        )}
      </div>

      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
        {tasks.data && <HeatBanner heat={tasks.data.heat} />}
        {tasks.data && <SkipSuggestions suggestions={tasks.data.skipSuggestions} showToast={showToast} />}
        {tasks.data && <DormancySuggestions suggestions={tasks.data.dormancySuggestions} today={today} showToast={showToast} />}
        {tasks.data && <VacationBanner data={tasks.data} />}
        <NetatmoStaleNotice />
        {tasks.data && <GatherSuggestion tasks={all} today={today} onGather={gather} />}
        {tasks.isPending ? (
          <>
            <div className="h-40 animate-pulse rounded-3xl bg-surface" />
            <div className="h-24 animate-pulse rounded-3xl bg-surface" />
          </>
        ) : tasks.isError ? (
          <div className="rounded-3xl bg-alert-bg p-4 text-alert">
            <p>Kunne ikke hente oppgavene.</p>
            <button onClick={() => tasks.refetch()} className="mt-2 rounded-full bg-surface px-4 py-2 text-sm">
              Prøv igjen
            </button>
          </div>
        ) : tab === 'today' ? (
          dueToday.length === 0 ? (
            typeFilter && allToday.length > 0 ? (
              <div className="rounded-3xl bg-surface p-6 text-center text-subtle">
                <p>Ingen {taskTypes[typeFilter].label.toLowerCase()} igjen i dag 🌱</p>
                <button onClick={() => setTypeFilter(null)} className="mt-3 min-h-10 rounded-full bg-muted px-4 text-sm font-medium text-primary">
                  Vis alle ({allToday.length})
                </button>
              </div>
            ) : (
              <p className="rounded-3xl bg-surface p-6 text-center text-subtle">Alt er gjort for i dag 🌱</p>
            )
          ) : bulk ? (
            <BulkToday tasks={dueToday} today={today} onExit={() => setBulk(false)} showToast={showToast} failed={failed} />
          ) : (
            rooms.map(([room, list]) => {
              const overdue = list.filter((t) => t.due < today);
              const { rest, pots } = splitPotFertilizing(list, today);
              return (
                <div key={room} id={roomId(room)} data-room={room} className="scroll-mt-32 rounded-3xl bg-surface p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold">
                      {room} <span className="font-normal text-subtle">· {new Set(list.map((t) => t.plantId)).size}</span>
                    </h2>
                    {overdue.length > 0 && (
                      <button
                        onClick={() => done(overdue.map((t) => ({ scheduleId: t.scheduleId })), overdue, 'hoppet-over')}
                        className="min-h-9 rounded-full bg-muted px-3 text-sm"
                        aria-label={`Hopp over ${overdue.length} forfalte oppgaver i ${room}`}
                      >
                        Hopp over forfalte ({overdue.length})
                      </button>
                    )}
                  </div>
                  <ul className="space-y-4">
                    {byPlant(rest).map((plantTasks) => (
                      <li key={plantTasks[0].plantId}>
                        <PlantTasks tasks={plantTasks} {...rowProps} onSnooze={postpone} />
                      </li>
                    ))}
                    {pots.map((g) => (
                      <li key={g.potId}>
                        <PotRow group={g} today={today} onDone={donePot} onMore={(x) => setSheet({ task: x.tasks[0], group: x.tasks })} />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )
        ) : upcoming.length === 0 ? (
          <p className="rounded-3xl bg-surface p-6 text-center text-subtle">Ingenting planlagt de neste 14 dagene.</p>
        ) : (
          groupBy(upcoming, (t) => t.due).map(([day, list]) => (
            <div key={day} className="rounded-3xl bg-surface p-4">
              <h2 className="mb-3 font-semibold">
                {capitalize(relativeDay(day, today))} <span className="font-normal text-subtle">· {list.length}</span>
              </h2>
              <ul className="space-y-4">
                {byPlant(list).map((plantTasks) => (
                  <li key={plantTasks[0].plantId}>
                    <PlantTasks tasks={plantTasks} {...rowProps} showRoom />
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>

      {/* Plass til toasten så den ikke dekker de nederste avkrysningene */}
      {toast && <div className="h-14" aria-hidden />}

      {sheet && (
        <DoneSheet
          task={sheet.task}
          group={sheet.group}
          waterTasks={(sheet.group ?? [sheet.task])
            .map((t) => partnerTask(all, t, 'vanning', today, 2))
            .filter((t): t is DueTask => !!t)}
          today={localToday()}
          onClose={() => setSheet(null)}
          onSubmit={(items, tasksDone, outcome, watered) => {
            setSheet(null);
            done(items, tasksDone, outcome, watered ? 'Gjødsling og vanning registrert' : undefined);
          }}
        />
      )}

      <LearnPrompt
        question={learn}
        onClose={closeLearn}
        onLearned={(id, previous) => learn?.kind === 'moist' && learnedBefore.current.set(id, previous)}
      />
      <Toast toast={toast} onClose={closeToast} />
    </section>
  );
}

type RowProps = {
  today: string;
  showRoom?: boolean;
  onDone: (t: DueTask) => void;
  onMore: (t: DueTask) => void;
  canFertilizer?: (t: DueTask) => DueTask | undefined;
  onSnooze?: (t: DueTask) => void;
};

/** Planten vises én gang, med alle oppgavene sine under navnet */
function PlantTasks({ tasks, showRoom, ...props }: RowProps & { tasks: DueTask[] }) {
  const plant = tasks[0];
  const sub = [showRoom && plant.locationName, plant.zoneName].filter(Boolean).join(' · ');
  const [viewing, setViewing] = useState(false);

  return (
    <div>
      <div className="flex items-center gap-3">
        {plant.photoId ? (
          <button onClick={() => setViewing(true)} aria-label={`Vis bilde av ${plant.plantName}`} className="shrink-0 rounded-full">
            <img src={`/api/photos/${plant.photoId}/128`} alt="" loading="lazy" className="size-12 rounded-full bg-muted object-cover" />
          </button>
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted">
            <Leaf size={20} aria-hidden />
          </span>
        )}
        <Link to={`/planter/${plant.plantId}`} className="block min-h-11 min-w-0 flex-1 py-0.5">
          <p className="truncate font-medium">{plant.plantName}</p>
          {sub && <p className="truncate text-sm text-subtle">{sub}</p>}
        </Link>
      </div>
      {viewing && plant.photoId && <PhotoViewer photoId={plant.photoId} onClose={() => setViewing(false)} />}
      <ul className="mt-1 space-y-1">
        {tasks.map((t) => (
          <li key={t.scheduleId}>
            <TaskLine task={t} {...props} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function TaskLine({ task, today, onDone, onMore, onSnooze, canFertilizer }: RowProps & { task: DueTask }) {
  const { icon: Icon } = taskTypes[task.taskType];
  const label = taskLabel(task);
  const late = daysBetween(task.due, today);
  const press = useLongPress(
    () => onDone(task),
    () => onMore(task),
  );

  return (
    <Swipeable onComplete={() => onDone(task)} onSnooze={onSnooze && (() => onSnooze(task))}>
    <HandedRow
      actions={
        <>
          {onSnooze && (
            <button
              onClick={() => onSnooze(task)}
              aria-label={`Utsett ${label.toLowerCase()} av ${task.plantName}`}
              className="flex size-11 items-center justify-center rounded-full text-subtle"
            >
              <AlarmClock size={20} aria-hidden />
            </button>
          )}
          <button
            {...press}
            aria-label={`Fullfør ${label.toLowerCase()} av ${task.plantName}. Hold inne for flere valg.`}
            className="flex size-11 touch-manipulation items-center justify-center rounded-full border-2 border-primary select-none [-webkit-touch-callout:none] active:bg-muted"
          >
            <Check size={20} aria-hidden />
          </button>
        </>
      }
    >
      <p className="flex min-w-0 items-center gap-1.5 text-sm">
        <Icon size={14} aria-hidden className="shrink-0" />
        <span className="truncate">{label}</span>
        {canFertilizer?.(task) && <FertilizeBadge />}
        {late > 0 ? (
          <span className="shrink-0 rounded-full bg-alert-bg px-2 text-xs font-medium whitespace-nowrap text-alert">{late} d sent</span>
        ) : late === 0 ? (
          <span className="shrink-0 rounded-full bg-muted px-2 text-xs">i dag</span>
        ) : null}
      </p>
    </HandedRow>
    </Swipeable>
  );
}
