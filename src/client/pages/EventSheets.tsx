import { ArrowLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BottomSheet } from '../components';
import { AiPlanSheet } from '../components/AiPlanSheet';
import { useHandedness } from '../lib/hooks';
import { CUSTOM, milestoneLabel, POT_MATERIALS, TEMPLATES, templateFor, type MilestoneTemplate } from '../lib/milestones';
import {
  formatDate,
  useCreateMilestone,
  useDeleteEvent,
  useUpdateEvent,
  type PlantDetail,
  type PlantEvent,
  type PlantField,
  type PlantSet,
} from '../lib/plants';
import { useLocations, usePots, type Location, type Pot } from '../lib/inventory';
import { capitalize, localToday } from '../lib/tasks';
import { isTaskType, taskTypes } from '../lib/taskTypes';

const field = 'mt-1 block w-full rounded-2xl bg-bg px-3 py-2.5 text-base';

// --- Visning av endringer ---

type Options = { locations: Location[]; pots: Pot[] };

/** Steder med soner og potter fra innstillingene */
function useOptions() {
  const locations = useLocations();
  const pots = usePots();
  return { data: locations.data && pots.data ? ({ locations: locations.data, pots: pots.data } satisfies Options) : undefined };
}

const fieldLabels: Record<PlantField, string> = {
  zoneId: 'Plassering',
  potId: 'Potte',
  potDiameterCm: 'Diameter',
  potMaterial: 'Materiale',
  hasDrainage: 'Drenering',
  soil: 'Jord',
  inGround: 'I bakken',
  status: 'Status',
  wakeUpOn: 'Vekk opp',
  archivedAt: 'Arkivert',
  archiveNote: 'Arkivnotat',
};

function zoneName(options: Options | undefined, id: string) {
  for (const l of options?.locations ?? []) {
    const z = l.zones.find((z) => z.id === id);
    if (z) return `${l.name} · ${z.name}`;
  }
  return 'Ukjent sone';
}

function valueText(f: PlantField, v: unknown, options: Options | undefined, today: string) {
  if (v === null || v === undefined || v === '') {
    return f === 'zoneId' ? 'Uten sone' : f === 'potId' ? 'Egen potte' : f === 'archivedAt' ? 'Ikke arkivert' : f === 'wakeUpOn' || f === 'archiveNote' ? 'Ingen' : 'Ukjent';
  }
  switch (f) {
    case 'zoneId':
      return zoneName(options, String(v));
    case 'potId':
      return options?.pots.find((p) => p.id === v)?.name ?? 'Ukjent potte';
    case 'wakeUpOn':
    case 'archivedAt':
      return formatDate(String(v), today);
    case 'potDiameterCm':
      return `${v} cm`;
    case 'hasDrainage':
    case 'inGround':
      return v ? 'Ja' : 'Nei';
    default:
      return capitalize(String(v));
  }
}

/** «Plassering: Kontor · Vindu vest → Stue · Ved TV» */
export function ChangeList({ changes }: { changes: NonNullable<PlantEvent['changes']> }) {
  const options = useOptions().data;
  const today = localToday();
  const entries = Object.entries(changes) as [PlantField, { from: unknown; to: unknown }][];
  return (
    <ul className="space-y-0.5">
      {entries.map(([f, c]) => (
        <li key={f}>
          <span className="text-subtle">{fieldLabels[f] ?? f}:</span> {valueText(f, c.from, options, today)} → {valueText(f, c.to, options, today)}
        </li>
      ))}
    </ul>
  );
}

// --- Felles skjemadeler ---

type DateValue = { date: string; precision: 'day' | 'month' };

function DateField({ value, today, onChange }: { value: DateValue; today: string; onChange: (v: DateValue) => void }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Dato</span>
        <div className="flex rounded-full bg-muted p-0.5 text-xs" role="group" aria-label="Hvor nøyaktig er datoen">
          {(
            [
              ['day', 'Dag'],
              ['month', 'Bare måned'],
            ] as const
          ).map(([p, label]) => (
            <button
              key={p}
              type="button"
              aria-pressed={value.precision === p}
              onClick={() => onChange({ date: p === 'month' ? `${value.date.slice(0, 7)}-01` : value.date, precision: p })}
              className={`min-h-8 rounded-full px-3 ${value.precision === p ? 'bg-primary font-medium text-on-primary' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {value.precision === 'month' ? (
        <input
          type="month"
          aria-label="Måned"
          value={value.date.slice(0, 7)}
          max={today.slice(0, 7)}
          onChange={(e) => e.target.value && onChange({ date: `${e.target.value}-01`, precision: 'month' })}
          className={field}
        />
      ) : (
        <input
          type="date"
          aria-label="Dato"
          value={value.date}
          max={today}
          onChange={(e) => e.target.value && onChange({ date: e.target.value, precision: 'day' })}
          className={field}
        />
      )}
    </div>
  );
}

function ActionChips({ keys, selected, onToggle }: { keys: string[]; selected: string[]; onToggle: (k: string) => void }) {
  if (!keys.length) return null;
  return (
    <div>
      <p className="text-sm font-medium">Hva ble gjort</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {keys.map((k) => {
          const on = selected.includes(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(k)}
              className={`min-h-9 rounded-full px-3 text-sm ${on ? 'bg-primary font-medium text-on-primary' : 'bg-muted'}`}
            >
              {milestoneLabel(k)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Avbryt og hovedknappen; hovedknappen på tommelsiden */
function SheetButtons({ onCancel, cancelLabel = 'Avbryt', children }: { onCancel: () => void; cancelLabel?: string; children: ReactNode }) {
  const left = useHandedness() === 'left';
  return (
    <div className={`mt-5 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
      <button type="button" onClick={onCancel} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
        {cancelLabel}
      </button>
      {children}
    </div>
  );
}

const primary = 'min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-50';

const errorText = (e: unknown) => {
  try {
    const j = JSON.parse((e as Error).message) as { error?: unknown };
    if (typeof j.error === 'string') return j.error;
  } catch {
    // ikke JSON
  }
  return 'Kunne ikke lagre. Prøv igjen.';
};

// --- Ny hendelse ---

type PotMode = 'pot' | 'own' | 'ground';

/** Milepæler som endrer forholdene planten står i */
const NEW_CONDITIONS = ['flyttet', 'tatt-inn', 'plantet-ut', 'ompottet'];

export function NewEventSheet({ data, onClose }: { data: PlantDetail; onClose: () => void }) {
  const { plant: p, today } = data;
  const [template, setTemplate] = useState<MilestoneTemplate | null>(null);
  const create = useCreateMilestone(p.id);
  const options = useOptions();

  const [customType, setCustomType] = useState('');
  const [date, setDate] = useState<DateValue>({ date: today, precision: 'day' });
  const [note, setNote] = useState('');
  const [actions, setActions] = useState<string[]>([]);
  const [zoneId, setZoneId] = useState(p.zoneId ?? '');
  const [potMode, setPotMode] = useState<PotMode>(p.inGround ? 'ground' : p.potId ? 'pot' : 'own');
  const [potId, setPotId] = useState(p.potId ?? '');
  const [diameter, setDiameter] = useState(p.potDiameterCm ? String(p.potDiameterCm) : '');
  const [material, setMaterial] = useState(p.potMaterial ?? '');
  const [drainage, setDrainage] = useState(p.hasDrainage === null ? '' : p.hasDrainage ? 'ja' : 'nei');
  const [soil, setSoil] = useState(p.soil ?? '');
  // Etter Flyttet, Tatt inn, Plantet ut og Ompottet: «Lag ny plan for nye forhold?»
  const [saved, setSaved] = useState<{ eventId: string; label: string } | null>(null);
  const [planning, setPlanning] = useState(false);

  function choose(t: MilestoneTemplate) {
    setTemplate(t);
    setActions(t.actions?.filter((a) => a.on).map((a) => a.key) ?? []);
    create.reset();
  }

  const fields = template?.fields ?? [];
  const isCustom = template === CUSTOM;
  const type = isCustom ? customType.trim() : (template?.type ?? '');

  function submit() {
    const set: PlantSet = {};
    if (fields.includes('zone')) set.zoneId = zoneId || null;
    if (fields.includes('pot')) {
      set.inGround = potMode === 'ground';
      set.potId = potMode === 'pot' ? potId || null : null;
      if (potMode === 'own') {
        set.potDiameterCm = diameter ? Number(diameter) : null;
        set.potMaterial = material || null;
        set.hasDrainage = drainage === '' ? null : drainage === 'ja';
      }
      set.soil = soil.trim() || null;
    }
    create.mutate(
      { type, occurredOn: date.date, datePrecision: date.precision, note: note.trim() || null, actions, set },
      { onSuccess: (r) => (NEW_CONDITIONS.includes(type) ? setSaved({ eventId: r.eventId, label: template?.label ?? type }) : onClose()) },
    );
  }

  if (planning && saved) return <AiPlanSheet plantId={p.id} plantName={p.name} reason={saved.eventId} onClose={onClose} />;
  if (saved) {
    return (
      <BottomSheet title={`${saved.label}: ${p.name}`} onClose={onClose}>
        <h2 className="text-lg font-semibold">{saved.label} er lagret</h2>
        <p className="mb-1 text-sm text-subtle">{p.name}</p>
        <p className="text-sm">Lag ny plan for nye forhold? AI foreslår intervaller for der planten står nå, og du velger hva som tas i bruk.</p>
        <SheetButtons onCancel={onClose} cancelLabel="Ikke nå">
          <button type="button" onClick={() => setPlanning(true)} className={primary}>
            Lag ny plan
          </button>
        </SheetButtons>
      </BottomSheet>
    );
  }

  if (!template) {
    return (
      <BottomSheet title={`Ny hendelse: ${p.name}`} onClose={onClose}>
        <h2 className="text-lg font-semibold">Ny hendelse</h2>
        <p className="mb-4 text-sm text-subtle">Hva har skjedd med {p.name}?</p>
        <ul className="grid grid-cols-3 gap-2">
          {[...TEMPLATES, CUSTOM].map((t) => (
            <li key={t.label}>
              <button
                onClick={() => choose(t)}
                className="flex min-h-20 w-full flex-col items-center justify-center gap-1 rounded-2xl bg-muted p-2 text-center text-sm leading-tight"
              >
                <t.icon size={22} aria-hidden />
                {t.label}
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>
    );
  }

  const validPot = potMode !== 'pot' || !!potId;
  const validDiameter = !diameter || (Number.isInteger(Number(diameter)) && Number(diameter) > 0);
  const canSave = !!type && validPot && validDiameter && !create.isPending;

  return (
    <BottomSheet title={`${template.label}: ${p.name}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) submit();
        }}
      >
        <div className="mb-4 flex items-center gap-2">
          <button type="button" onClick={() => setTemplate(null)} aria-label="Velg en annen hendelse" className="-ml-2 flex size-11 items-center justify-center rounded-full">
            <ArrowLeft size={20} aria-hidden />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{isCustom ? 'Egen hendelse' : template.label}</h2>
            <p className="truncate text-sm text-subtle">{p.name}</p>
          </div>
        </div>
        <div className="space-y-4">
          {isCustom && (
            <label className="block text-sm font-medium">
              Hva skjedde?
              <input value={customType} onChange={(e) => setCustomType(e.target.value)} maxLength={40} required className={field} placeholder="F.eks. Satt i vann" />
            </label>
          )}
          <DateField value={date} today={today} onChange={setDate} />

          {fields.includes('zone') && (
            <label className="block text-sm font-medium">
              Ny plassering
              <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className={field}>
                <option value="">Uten sone</option>
                {options.data?.locations.map((l) => (
                  <optgroup key={l.id} label={l.name}>
                    {l.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          )}

          {fields.includes('pot') && (
            <>
              <div>
                <p className="text-sm font-medium">Ny potte</p>
                <div className="mt-1 flex rounded-full bg-muted p-1 text-sm" role="group" aria-label="Type potte">
                  {(
                    [
                      ['pot', 'Felles potte'],
                      ['own', 'Egen potte'],
                      ['ground', 'I bakken'],
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={potMode === m}
                      onClick={() => setPotMode(m)}
                      className={`min-h-9 flex-1 rounded-full ${potMode === m ? 'bg-primary font-medium text-on-primary' : ''}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {potMode === 'pot' && (
                <label className="block text-sm font-medium">
                  Potte
                  <select value={potId} onChange={(e) => setPotId(e.target.value)} className={field}>
                    <option value="">Velg potte</option>
                    {options.data?.pots.map((pot) => (
                      <option key={pot.id} value={pot.id}>
                        {pot.name}
                        {pot.sizeLiters ? ` (${Number(pot.sizeLiters).toLocaleString('nb-NO')} L)` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {potMode === 'own' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-medium">
                    Diameter (cm)
                    <input type="number" inputMode="numeric" min={1} value={diameter} onChange={(e) => setDiameter(e.target.value)} className={field} />
                  </label>
                  <label className="block text-sm font-medium">
                    Materiale
                    <select value={material} onChange={(e) => setMaterial(e.target.value)} className={field}>
                      <option value="">Ukjent</option>
                      {POT_MATERIALS.map((m) => (
                        <option key={m} value={m}>
                          {capitalize(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="col-span-2 block text-sm font-medium">
                    Drenering
                    <select value={drainage} onChange={(e) => setDrainage(e.target.value)} className={field}>
                      <option value="">Ukjent</option>
                      <option value="ja">Ja, hull i bunnen</option>
                      <option value="nei">Nei</option>
                    </select>
                  </label>
                </div>
              )}
              <label className="block text-sm font-medium">
                Jord
                <input value={soil} onChange={(e) => setSoil(e.target.value)} maxLength={40} list="soil-types" className={field} placeholder="F.eks. allround" />
                <datalist id="soil-types">
                  {['Allround', 'Plantejord', 'Kaktusjord', 'Orkidébark', 'Såjord', 'Urtejord', 'Hagejord'].map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>
            </>
          )}

          <ActionChips
            keys={template.actions?.map((a) => a.key) ?? []}
            selected={actions}
            onToggle={(k) => setActions((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]))}
          />

          <label className="block text-sm font-medium">
            Notat
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={`${field} resize-none`} />
          </label>

          {template.effect && <p className="rounded-2xl bg-accent p-3 text-sm">{template.effect}</p>}
          {create.isError && <p className="text-sm text-alert">{errorText(create.error)}</p>}
        </div>
        <SheetButtons onCancel={onClose}>
          <button type="submit" disabled={!canSave} className={primary}>
            {create.isPending ? 'Lagrer …' : 'Lagre'}
          </button>
        </SheetButtons>
      </form>
    </BottomSheet>
  );
}

// --- Rediger eller slett ---

export function EditEventSheet({ data, event: e, onClose }: { data: PlantDetail; event: PlantEvent; onClose: () => void }) {
  const { plant: p, today } = data;
  const update = useUpdateEvent(p.id);
  const remove = useDeleteEvent(p.id);
  const isMilestone = e.kind === 'milepæl';
  const template = templateFor(e.type);
  const isCustom = isMilestone && !template && !isTaskType(e.type);

  const [type, setType] = useState(e.type);
  const [date, setDate] = useState<DateValue>({ date: e.occurredOn, precision: e.datePrecision });
  const [note, setNote] = useState(e.note ?? '');
  const [actions, setActions] = useState<string[]>(e.actions ?? []);
  const [confirming, setConfirming] = useState(false);
  const [restore, setRestore] = useState(true);

  const label = isMilestone
    ? milestoneLabel(e.type)
    : isTaskType(e.type)
      ? taskTypes[e.type].label
      : milestoneLabel(e.type);
  const actionKeys = [...new Set([...(template?.actions?.map((a) => a.key) ?? []), ...(e.actions ?? [])])];
  // Gamle diagnosenotater er JSON og skal ikke redigeres som tekst
  const noteIsJson = e.note?.trimStart().startsWith('{') ?? false;

  function save() {
    update.mutate(
      {
        id: e.id,
        occurredOn: date.date,
        datePrecision: date.precision,
        ...(isCustom && { type: type.trim() }),
        ...(!noteIsJson && { note: note.trim() || null }),
        actions,
      },
      { onSuccess: onClose },
    );
  }

  const restorable = e.restorable.length > 0;
  const restoreText = restorable
    ? e.restorable.map((f) => (f === 'plan' ? 'pleieplanen' : fieldLabels[f].toLowerCase())).join(', ')
    : '';

  if (confirming) {
    return (
      <BottomSheet title={`Slett ${label.toLowerCase()}`} onClose={onClose}>
        <h2 className="text-lg font-semibold">Slette {label.toLowerCase()}?</h2>
        <p className="mb-4 text-sm text-subtle">
          {formatDate(e.occurredOn, today, e.datePrecision)}. Dette kan ikke angres.
        </p>
        {(e.changes || restorable) && (
          <div className="space-y-3 text-sm">
            {e.changes && (
              <div className="rounded-2xl bg-bg p-3">
                <ChangeList changes={e.changes} />
              </div>
            )}
            {restorable ? (
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={restore} onChange={(ev) => setRestore(ev.target.checked)} className="mt-0.5 size-5 accent-current" />
                <span>Sett planten tilbake som før ({restoreText})</span>
              </label>
            ) : (
              <p className="text-subtle">Planten er endret siden, så den blir stående som den er nå.</p>
            )}
          </div>
        )}
        {remove.isError && <p className="mt-3 text-sm text-alert">{errorText(remove.error)}</p>}
        <SheetButtons onCancel={() => setConfirming(false)}>
          <button
            onClick={() => remove.mutate({ id: e.id, restore: restorable && restore }, { onSuccess: onClose })}
            disabled={remove.isPending}
            className="min-h-12 flex-[2] rounded-full bg-alert-bg font-semibold text-alert disabled:opacity-50"
          >
            {remove.isPending ? 'Sletter …' : 'Slett'}
          </button>
        </SheetButtons>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet title={`${label}: ${p.name}`} onClose={onClose}>
      <h2 className="text-lg font-semibold">{label}</h2>
      <p className="mb-4 text-sm text-subtle">{p.name}</p>
      {isMilestone ? (
        <form
          className="space-y-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            save();
          }}
        >
          {isCustom && (
            <label className="block text-sm font-medium">
              Hva skjedde?
              <input value={type} onChange={(ev) => setType(ev.target.value)} maxLength={40} required className={field} />
            </label>
          )}
          <DateField value={date} today={today} onChange={setDate} />
          <ActionChips
            keys={actionKeys}
            selected={actions}
            onToggle={(k) => setActions((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]))}
          />
          {!noteIsJson && (
            <label className="block text-sm font-medium">
              Notat
              <textarea value={note} onChange={(ev) => setNote(ev.target.value)} rows={3} className={`${field} resize-none`} />
            </label>
          )}
          {e.changes && (
            <div className="rounded-2xl bg-bg p-3 text-sm">
              <p className="mb-1 font-medium">Endret</p>
              <ChangeList changes={e.changes} />
            </div>
          )}
          {update.isError && <p className="text-sm text-alert">{errorText(update.error)}</p>}
          <SheetButtons onCancel={onClose}>
            <button type="submit" disabled={update.isPending || (isCustom && !type.trim())} className={primary}>
              {update.isPending ? 'Lagrer …' : 'Lagre'}
            </button>
          </SheetButtons>
        </form>
      ) : (
        <div className="space-y-2 text-sm">
          <p>
            {formatDate(e.occurredOn, today, e.datePrecision)}
            {e.outcome === 'hoppet-over' && ' · hoppet over'}
            {e.fertilizerName && ` · ${e.fertilizerName}`}
          </p>
          {e.note && <p className="whitespace-pre-line">{e.note}</p>}
          <p className="text-subtle">Stell registreres fra I dag og kan bare slettes her.</p>
        </div>
      )}
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="mt-3 min-h-12 w-full rounded-full font-medium text-alert"
      >
        Slett hendelsen
      </button>
    </BottomSheet>
  );
}
