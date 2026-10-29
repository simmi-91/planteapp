import { ArrowLeft, Flag, Leaf, Plus, Stethoscope, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { HandedRow } from '../components';
import { AiPlanButton } from '../components/AiPlanSheet';
import { PlanExplanation } from '../components/PlanExplanation';
import { ApiError } from '../lib/api';
import { milestoneLabel, templateFor } from '../lib/milestones';
import {
  formatDate,
  parseDiagnosis,
  usePlant,
  type Adjustment,
  type Diagnosis,
  type DueSkip,
  type PlantDetail,
  type PlantEvent,
  type PlantPhoto,
  type PlantSchedule,
} from '../lib/plants';
import { capitalize, daysBetween, relativeDay } from '../lib/tasks';
import { isTaskType, taskTypes } from '../lib/taskTypes';
import { ChangeList, EditEventSheet, NewEventSheet } from './EventSheets';
import { VacationButton } from '../components/VacationButton';
import { PlacementButton } from '../components/PlacementSheet';
import { StatusActions } from './StatusSheets';

const skipText: Record<DueSkip, string> = {
  avslått: 'Avslått',
  arkivert: 'Planten er arkivert',
  dvale: 'Pause mens planten er i dvale',
  'ikke-dvale': 'Brukes når planten er i dvale',
  ferie: 'Pause mens planten er på ferie',
  'ikke-nå': 'Ikke nødvendig nå',
  pause: 'Midlertidig pause',
  'ingen-dato': 'Ingen dato satt',
};

const lightText: Record<string, string> = { mørkt: 'Mørkt', skygge: 'Skygge', indirekte: 'Indirekte lys', sol: 'Sol' };

const ONE_OFF = ['ompotting', 'hypping', 'beskjæring', 'vekk-opp'];

const every = (days: number) => (days === 1 ? 'hver dag' : `hver ${days}. dag`);

function scheduleLabel(s: { taskType: PlantSchedule['taskType']; customLabel: string }) {
  return (s.taskType === 'egen' && s.customLabel) || taskTypes[s.taskType].label;
}

export function PlantDetailPage() {
  const { id = '' } = useParams();
  const plant = usePlant(id);
  const navigate = useNavigate();
  const [viewing, setViewing] = useState<string | null>(null);

  // Tilbake til listen med filtrene som var der; direkte lenke går til listen
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/planter'));

  return (
    <section className="space-y-4">
      <button onClick={back} className="-ml-2 flex min-h-11 items-center gap-1 rounded-full pr-4 pl-2 font-medium">
        <ArrowLeft size={20} aria-hidden />
        Planter
      </button>

      {plant.isPending ? (
        <>
          <div className="aspect-square animate-pulse rounded-3xl bg-surface" />
          <div className="h-24 animate-pulse rounded-3xl bg-surface" />
        </>
      ) : plant.isError ? (
        <div className="rounded-3xl bg-alert-bg p-4 text-alert">
          {plant.error instanceof ApiError && plant.error.status === 404 ? (
            <>
              <p>Fant ikke planten.</p>
              <Link to="/planter" className="mt-2 inline-block rounded-full bg-surface px-4 py-2 text-sm">
                Til plantene
              </Link>
            </>
          ) : (
            <>
              <p>Kunne ikke hente planten.</p>
              <button onClick={() => plant.refetch()} className="mt-2 rounded-full bg-surface px-4 py-2 text-sm">
                Prøv igjen
              </button>
            </>
          )}
        </div>
      ) : (
        <Detail data={plant.data} onView={setViewing} />
      )}

      {viewing && <PhotoViewer photoId={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}

function Detail({ data, onView }: { data: PlantDetail; onView: (photoId: string) => void }) {
  const { plant: p, zone, location, pot, today } = data;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<PlantEvent | null>(null);
  const place = [location?.name, zone?.name].filter(Boolean).join(' · ');
  const archived = !!p.archivedAt;

  return (
    <>
      {p.coverPhotoId ? (
        <button onClick={() => onView(p.coverPhotoId!)} className="block w-full" aria-label="Vis bildet i full størrelse">
          <img
            src={`/api/photos/${p.coverPhotoId}/512`}
            srcSet={`/api/photos/${p.coverPhotoId}/512 512w, /api/photos/${p.coverPhotoId}/1600 1600w`}
            sizes="(min-width: 36rem) 34rem, calc(100vw - 2rem)"
            alt={p.name}
            className="aspect-square w-full rounded-3xl bg-muted object-cover"
          />
        </button>
      ) : (
        <div className="flex aspect-[2/1] items-center justify-center rounded-3xl bg-surface">
          <Leaf size={48} aria-hidden className="text-subtle" />
        </div>
      )}

      <div>
        <h1 className="text-3xl font-bold break-words">{p.name}</h1>
        {p.latinName && <p className="text-subtle italic">{p.latinName}</p>}
        {p.commonName && p.commonName !== p.name && <p className="text-sm text-subtle">{p.commonName}</p>}
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          {archived && <Badge alert>Arkivert {formatDate(p.archivedAt!, today)}</Badge>}
          {p.status === 'dvale' && <Badge>Dvale{p.wakeUpOn && ` til ${formatDate(p.wakeUpOn, today)}`}</Badge>}
          {(p.onVacation || pot?.onVacation) && <Badge>Ferie{!p.onVacation && pot ? ' (potta)' : ''}</Badge>}
          {p.lifespan && <Badge>{p.lifespan === 'staude' ? 'Staude' : 'Ettårig'}</Badge>}
        </div>
        {archived && p.archiveNote && <p className="mt-2 text-sm whitespace-pre-line text-subtle">{p.archiveNote}</p>}
      </div>

      <StatusActions data={data} />
      {!archived && <VacationButton data={data} />}
      {!archived && <PlacementButton data={data} />}

      <Card title="Om planten">
        <dl className="space-y-2 text-sm">
          <Info label="Plassering">{place || 'Uten rom'}</Info>
          {zone?.lightLevel && <Info label="Lys">{lightText[zone.lightLevel] ?? zone.lightLevel}</Info>}
          <Info label="Potte">{potText(data)}</Info>
          {p.soil && <Info label="Jord">{p.soil}</Info>}
        </dl>
        {p.notes && <p className="mt-3 text-sm whitespace-pre-line">{p.notes}</p>}
      </Card>

      <Card title="Pleieplan">
        {data.adjustments.length > 0 && (
          <ul className="mb-3 space-y-2">
            {data.adjustments.map((a) => (
              <li key={a.id} className="rounded-2xl bg-accent px-3 py-2 text-sm">
                {adjustmentText(a, today)}
              </li>
            ))}
          </ul>
        )}
        {data.schedules.length === 0 ? (
          <p className="text-sm text-subtle">Ingen pleieplan ennå.</p>
        ) : (
          <ul className="space-y-3">
            {sortSchedules(data.schedules.filter((s) => s.taskType !== 'vekk-opp' || p.status === 'dvale')).map((s) => (
              <li key={s.id}>
                <ScheduleRow schedule={s} today={today} />
              </li>
            ))}
          </ul>
        )}
        {!archived && <AiPlanButton plantId={p.id} plantName={p.name} aiPlanAt={data.aiPlanAt} today={today} />}
        {!p.archivedAt && (
          <details className="mt-4 border-t border-muted pt-3">
            <summary className="min-h-9 cursor-pointer text-sm font-medium">Hvorfor disse intervallene?</summary>
            <div className="mt-2">
              <PlanExplanation plantId={p.id} />
            </div>
          </details>
        )}
      </Card>

      <div className="rounded-3xl bg-surface p-4">
        <div className="mb-3">
          <HandedRow
            actions={
              !archived && (
                <>
                  <Link to="diagnose" className="flex min-h-11 items-center gap-1 rounded-full bg-muted pr-4 pl-3 text-sm font-medium">
                    <Stethoscope size={18} aria-hidden />
                    Diagnose
                  </Link>
                <button onClick={() => setAdding(true)} className="flex min-h-11 items-center gap-1 rounded-full bg-primary pr-4 pl-3 text-sm font-semibold text-on-primary">
                  <Plus size={18} aria-hidden />
                  Hendelse
                </button>
                </>
              )
            }
          >
            <h2 className="font-semibold">Logg</h2>
          </HandedRow>
        </div>
        <Log events={data.events} today={today} onOpen={setEditing} />
      </div>

      {data.photos.length > 0 && (
        <Card title={`Bilder · ${data.photos.length}`}>
          <Gallery photos={data.photos} today={today} onView={onView} />
        </Card>
      )}

      {adding && <NewEventSheet data={data} onClose={() => setAdding(false)} />}
      {editing && <EditEventSheet data={data} event={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** «Ingen gjødsling til 10. desember – ompottet» */
function adjustmentText(a: Adjustment, today: string) {
  const task = taskTypes[a.taskType].label.toLowerCase();
  const what = a.factor === 0 ? `Ingen ${task}` : a.factor > 1 ? `Sjeldnere ${task}` : `Oftere ${task}`;
  return `${what} til ${formatDate(a.endsOn, today)} – ${a.reason}`;
}

function potText({ plant: p, pot }: PlantDetail) {
  if (p.inGround) return 'I bakken';
  if (pot) {
    const extra = [pot.sizeLiters && `${Number(pot.sizeLiters).toLocaleString('nb-NO')} L`, pot.diameterCm && `${pot.diameterCm} cm`, pot.material]
      .filter(Boolean)
      .join(', ');
    return extra ? `${pot.name} (${extra})` : pot.name;
  }
  const own = [p.potDiameterCm && `${p.potDiameterCm} cm`, p.potMaterial].filter(Boolean).join(', ');
  return own ? `Egen potte, ${own}` : 'Ikke registrert';
}

const typeOrder = Object.keys(taskTypes);

/** Aktive først i fast typerekkefølge, avslåtte til slutt */
const sortSchedules = (list: PlantSchedule[]) =>
  [...list].sort(
    (a, b) => Number(!a.enabled) - Number(!b.enabled) || typeOrder.indexOf(a.taskType) - typeOrder.indexOf(b.taskType),
  );

function ScheduleRow({ schedule: s, today }: { schedule: PlantSchedule; today: string }) {
  const { icon: Icon } = taskTypes[s.taskType];
  const label = scheduleLabel(s);

  let interval: string;
  if (!s.intervalDays) {
    interval = ONE_OFF.includes(s.taskType) ? 'Engangsoppgave' : 'Ved behov';
  } else {
    interval = capitalize(every(s.intervalDays));
    if (s.seasonalNow && s.seasonalNow !== s.intervalDays) interval = `${capitalize(every(s.seasonalNow))} nå (ellers ${every(s.intervalDays)})`;
    const base = s.seasonalNow ?? s.intervalDays;
    if (s.intervalNow && s.intervalNow !== base) interval += `, justert til ${every(s.intervalNow)}`;
  }

  let next: ReactNode = null;
  if (s.due) {
    const late = daysBetween(s.due, today);
    next =
      late > 0 ? (
        <span className="rounded-full bg-alert-bg px-2 text-xs font-medium whitespace-nowrap text-alert">{late} d sent</span>
      ) : (
        <span>Neste: {relativeDay(s.due, today, false)}</span>
      );
  } else if (s.skip && s.skip !== 'avslått') {
    next = <span>{skipText[s.skip]}</span>;
  }

  return (
    <div className={`flex items-start gap-3 ${s.enabled ? '' : 'opacity-50'}`}>
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
        <Icon size={16} aria-hidden />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">
          {label}
          {!s.enabled && <span className="font-normal text-subtle"> · avslått</span>}
        </p>
        <p className="text-subtle">{interval}</p>
        {s.enabled && (next || s.lastDone) && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-subtle">
            {next}
            {s.lastDone && <span>Sist: {formatDate(s.lastDone, today)}</span>}
          </p>
        )}
      </div>
    </div>
  );
}

const LOG_STEP = 20;

function Log({ events, today, onOpen }: { events: PlantEvent[]; today: string; onOpen: (e: PlantEvent) => void }) {
  const [shown, setShown] = useState(LOG_STEP);
  if (events.length === 0) return <p className="text-sm text-subtle">Ingenting logget ennå.</p>;
  return (
    <>
      <ol className="space-y-2">
        {events.slice(0, shown).map((e) => (
          <li key={e.id}>
            {/* div i stedet for button, så diagnoser med lister er gyldig innhold og leses opp */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpen(e)}
              onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && (k.preventDefault(), onOpen(e))}
              title={`${e.kind === 'milepæl' ? 'Endre eller slett' : 'Slett'} ${eventLabel(e).toLowerCase()}`}
              className="cursor-pointer rounded-2xl active:bg-muted"
            >
              {e.kind === 'milepæl' ? <Milestone event={e} today={today} /> : <CareEntry event={e} today={today} />}
            </div>
          </li>
        ))}
      </ol>
      {events.length > shown && (
        <button onClick={() => setShown((n) => n + LOG_STEP * 5)} className="mt-3 min-h-11 w-full rounded-full bg-muted text-sm font-medium">
          Vis flere ({events.length - shown})
        </button>
      )}
    </>
  );
}

const eventLabel = (e: PlantEvent) =>
  e.kind === 'stell' && isTaskType(e.type) ? taskTypes[e.type].label : milestoneLabel(e.type);

function CareEntry({ event: e, today }: { event: PlantEvent; today: string }) {
  const type = isTaskType(e.type) ? e.type : 'egen';
  const { icon: Icon } = taskTypes[type];
  const label = isTaskType(e.type) ? taskTypes[e.type].label : milestoneLabel(e.type);
  const skipped = e.outcome === 'hoppet-over';

  return (
    <div className={`flex items-start gap-3 text-sm ${skipped ? 'text-subtle' : ''}`}>
      <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${skipped ? 'border border-dashed border-subtle' : 'bg-muted'}`}>
        <Icon size={16} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2">
          <span className={`font-medium ${skipped ? 'line-through' : ''}`}>{label}</span>
          {skipped && <span className="rounded-full bg-muted px-2 text-xs text-primary">Hoppet over</span>}
          <span className="text-subtle">{formatDate(e.occurredOn, today, e.datePrecision)}</span>
        </p>
        {e.fertilizerName && <p className="text-subtle">{e.fertilizerName}</p>}
        {e.note && <Note note={e.note} />}
      </div>
    </div>
  );
}

function Milestone({ event: e, today }: { event: PlantEvent; today: string }) {
  const diagnosis = parseDiagnosis(e.note);
  // Arkiv og status sier tittelen selv; vis bare resten (f.eks. vekk-opp-dato)
  const shown = Object.entries(e.changes ?? {}).filter(([f]) => !['archivedAt', 'archiveNote', 'status'].includes(f));
  const changes = shown.length ? (Object.fromEntries(shown) as NonNullable<PlantEvent['changes']>) : null;
  const Icon = diagnosis ? Stethoscope : (templateFor(e.type)?.icon ?? Flag);
  return (
    <div className="rounded-2xl bg-accent p-3 text-sm">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface">
          <Icon size={16} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{milestoneLabel(e.type)}</p>
          <p className="text-subtle">{capitalize(formatDate(e.occurredOn, today, e.datePrecision))}</p>
          {e.actions && e.actions.length > 0 && (
            <p className="mt-1">{e.actions.map(milestoneLabel).join(', ')}</p>
          )}
          {changes && (
            <div className="mt-1">
              <ChangeList changes={changes} />
            </div>
          )}
        </div>
      </div>
      {e.note && <div className="mt-2">{diagnosis ? <DiagnosisNote d={diagnosis} /> : <Note note={e.note} />}</div>}
    </div>
  );
}

function Note({ note }: { note: string }) {
  const d = parseDiagnosis(note);
  if (d) return <DiagnosisNote d={d} />;
  return <p className="mt-0.5 break-words whitespace-pre-line">{note}</p>;
}

const severityStyle: Record<string, string> = {
  lav: 'bg-muted text-primary',
  mild: 'bg-muted text-primary',
  moderat: 'bg-alert-bg text-alert',
  alvorlig: 'bg-alert-bg text-alert font-semibold',
  høy: 'bg-alert-bg text-alert font-semibold',
};

function DiagnosisNote({ d }: { d: Diagnosis }) {
  const treatment = Array.isArray(d.treatment) ? d.treatment : d.treatment ? [d.treatment] : [];
  return (
    <div className="space-y-2 rounded-xl bg-surface p-3">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{d.diagnosis}</span>
        {d.severity && (
          <span className={`rounded-full px-2 text-xs ${severityStyle[d.severity] ?? 'bg-muted text-primary'}`}>{capitalize(d.severity)}</span>
        )}
      </p>
      {d.summary && <p>{d.summary}</p>}
      {d.cause && (
        <div>
          <p className="text-xs font-semibold text-subtle uppercase">Årsak</p>
          <p>{d.cause}</p>
        </div>
      )}
      {treatment.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-subtle uppercase">Behandling</p>
          <ul className="list-disc space-y-0.5 pl-5">
            {treatment.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      {d.prevention && (
        <div>
          <p className="text-xs font-semibold text-subtle uppercase">Forebygging</p>
          <p>{d.prevention}</p>
        </div>
      )}
      {d.chatSummary && <p className="text-subtle">Fra samtalen: {d.chatSummary}</p>}
    </div>
  );
}

function Gallery({ photos, today, onView }: { photos: PlantPhoto[]; today: string; onView: (id: string) => void }) {
  // Tidslinje: nyeste først, gruppert per dato
  const groups = new Map<string, PlantPhoto[]>();
  for (const ph of photos) groups.set(ph.takenOn, [...(groups.get(ph.takenOn) ?? []), ph]);
  return (
    <ol className="space-y-3">
      {[...groups].map(([date, list]) => (
        <li key={date}>
          <p className="mb-1 text-sm text-subtle">{capitalize(formatDate(date, today))}</p>
          <div className="grid grid-cols-2 gap-2">
            {list.map((ph) => (
              <button key={ph.id} onClick={() => onView(ph.id)} aria-label={`Vis bilde fra ${formatDate(date, today)}`}>
                <img src={`/api/photos/${ph.id}/512`} alt="" loading="lazy" className="aspect-square w-full rounded-2xl bg-muted object-cover" />
              </button>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Bildet i full størrelse. Lukkes med Escape, trykk eller lukkeknappen. */
function PhotoViewer({ photoId, onClose }: { photoId: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/90" role="dialog" aria-modal="true" aria-label="Bilde" onClick={onClose}>
      <img src={`/api/photos/${photoId}/1600`} alt="" className="max-h-full max-w-full object-contain" />
      <button
        onClick={onClose}
        aria-label="Lukk"
        className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 flex size-11 items-center justify-center rounded-full bg-black/60 text-white"
      >
        <X size={22} aria-hidden />
      </button>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-3xl bg-surface p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </div>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 text-subtle">{label}</dt>
      <dd className="min-w-0 flex-1 break-words">{children}</dd>
    </div>
  );
}

function Badge({ children, alert }: { children: ReactNode; alert?: boolean }) {
  return <span className={`rounded-full px-3 py-0.5 ${alert ? 'bg-alert-bg text-alert' : 'bg-accent'}`}>{children}</span>;
}

