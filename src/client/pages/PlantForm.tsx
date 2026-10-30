import { Camera, ChevronLeft, Droplets, FlaskConical, ImagePlus, Layers, ShowerHead, Shovel, Star, Trash2, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { BottomSheet } from '../components';
import { AiDraftButton } from '../components/AiPlanSheet';
import { IdentifyButtons } from '../components/IdentifySheet';
import type { AiPlan } from '../lib/aiPlan';
import { api } from '../lib/api';
import { useHandedness } from '../lib/hooks';
import type { IdentifyFill } from '../lib/identify';
import { intOrNull, POT_MATERIALS, str, textOrNull, useLocations, usePots } from '../lib/inventory';
import {
  deletePhoto,
  errorText,
  ONE_OFF,
  RECURRING,
  setCover,
  uploadPhoto,
  useInvalidatePlant,
  usePlantEdit,
  type EditSchedule,
  type OneOff,
  type PlantEditData,
  type PlantFields,
  type Recurring,
  type ScheduleInput,
} from '../lib/plantEdit';
import { localToday } from '../lib/tasks';
import { field, LoadState, NumberField, SelectField, TextArea, TextField, Toggle, TriState } from './settings/common';

const taskInfo: Record<Recurring | OneOff, { label: string; icon: LucideIcon }> = {
  vanning: { label: 'Vanning', icon: Droplets },
  gjødsling: { label: 'Gjødsling', icon: FlaskConical },
  dusjing: { label: 'Dusjing', icon: ShowerHead },
  ompotting: { label: 'Ompotting', icon: Shovel },
  hypping: { label: 'Hypping', icon: Layers },
};

const SOILS = ['Pottejord', 'Kaktusjord', 'Orkidébark', 'Leca', 'Pottejord med perlitt', 'Torvfri jord', 'Såjord', 'Hagejord'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];

type PotMode = 'egen' | 'delt' | 'bakken';
type RecState = { enabled: boolean; interval: string; seasonal: EditSchedule['seasonalIntervals']; keepSeasonal: boolean };
type OneOffState = { enabled: boolean; dueOn: string };

const DEFAULT_INTERVAL: Record<Recurring, number> = { vanning: 7, gjødsling: 14, dusjing: 7 };

function initialState(data?: PlantEditData) {
  const p = data?.plant;
  const sched = (t: string) => data?.schedules.find((s) => s.taskType === t);
  const rec = Object.fromEntries(
    RECURRING.map((t) => {
      const s = sched(t);
      // Ny plante: vanning og gjødsling på, dusjing av
      const enabled = s ? s.enabled : !data && t !== 'dusjing';
      return [t, { enabled, interval: str(s?.intervalDays ?? DEFAULT_INTERVAL[t]), seasonal: s?.seasonalIntervals ?? null, keepSeasonal: true }];
    }),
  ) as Record<Recurring, RecState>;
  const once = Object.fromEntries(
    ONE_OFF.map((t) => {
      const s = sched(t);
      return [t, { enabled: s?.enabled ?? false, dueOn: s?.dueOn ?? '' }];
    }),
  ) as Record<OneOff, OneOffState>;
  return {
    form: {
      name: p?.name ?? '',
      commonName: p?.commonName ?? '',
      latinName: p?.latinName ?? '',
      lifespan: p?.lifespan ?? null,
      zoneId: p?.zoneId ?? null,
      potMode: (p?.inGround ? 'bakken' : p?.potId ? 'delt' : 'egen') as PotMode,
      potId: p?.potId ?? null,
      potDiameterCm: str(p?.potDiameterCm),
      potMaterial: p?.potMaterial ?? null,
      hasDrainage: p?.hasDrainage ?? null,
      soil: p?.soil ?? '',
      notes: p?.notes ?? '',
    },
    rec,
    once,
  };
}
type Form = ReturnType<typeof initialState>['form'];

function placeOf(f: Form) {
  return {
    zoneId: f.zoneId,
    inGround: f.potMode === 'bakken',
    potId: f.potMode === 'delt' ? f.potId : null,
    potDiameterCm: f.potMode === 'egen' ? intOrNull(f.potDiameterCm) : null,
    potMaterial: f.potMode === 'egen' ? f.potMaterial : null,
  };
}

const seasonalText = (list: NonNullable<EditSchedule['seasonalIntervals']>) =>
  list.map((s) => `${s.months.map((m) => MONTHS[m - 1]).join(', ')}: hver ${s.intervalDays}. dag`).join(' · ');

export function PlantFormPage() {
  const { id } = useParams();
  const edit = usePlantEdit(id);
  if (id && !edit.data) {
    return (
      <section className="space-y-4">
        <BackLink id={id} />
        <LoadState query={edit} />
      </section>
    );
  }
  return <PlantForm key={id ?? 'ny'} data={edit.data} />;
}

function BackLink({ id }: { id?: string }) {
  return (
    <Link to={id ? `/planter/${id}` : '/planter'} className="-ml-1 inline-flex min-h-9 items-center gap-1 text-sm text-subtle">
      <ChevronLeft size={18} aria-hidden /> {id ? 'Til planten' : 'Planter'}
    </Link>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3 rounded-3xl bg-surface p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </div>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="text-sm font-medium">
      {label}
      <div className="mt-1 flex rounded-full bg-bg p-1" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`min-h-9 flex-1 rounded-full text-sm ${value === v ? 'bg-primary text-on-primary' : ''}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function PlantForm({ data }: { data?: PlantEditData }) {
  const navigate = useNavigate();
  const invalidate = useInvalidatePlant();
  const left = useHandedness() === 'left';
  const locations = useLocations().data ?? [];
  const pots = usePots().data ?? [];
  const plantId = data?.plant.id;

  const [init] = useState(() => initialState(data));
  const [f, setF] = useState(init.form);
  const [rec, setRec] = useState(init.rec);
  const [once, setOnce] = useState(init.once);
  const [logMove, setLogMove] = useState(true);
  const [pending, setPending] = useState<{ file: File; url: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoneFollowedPot, setZoneFollowedPot] = useState(false);
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  // Frigjør forhåndsvisningene
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  // Flytting/ompotting i forhold til lagret plassering
  const before = placeOf(init.form);
  const after = placeOf(f);
  const moved = !!data && before.zoneId !== after.zoneId;
  const repotted =
    !!data && (before.potId !== after.potId || before.inGround !== after.inGround || before.potDiameterCm !== after.potDiameterCm || before.potMaterial !== after.potMaterial);

  // Gjenkjenning: fyll feltene, legg såtips/notater til eksisterende notater og ta med bildet
  function applyIdentified(r: IdentifyFill) {
    setF((p) => ({
      ...p,
      name: r.name,
      commonName: r.commonName ?? p.commonName,
      latinName: r.latinName ?? p.latinName,
      lifespan: r.lifespan ?? p.lifespan,
      notes: r.notes ? [p.notes.trim(), r.notes].filter(Boolean).join('\n\n') : p.notes,
    }));
    const photo = r.photo;
    if (photo) {
      const item = { file: photo.file, url: URL.createObjectURL(photo.file) };
      setPending((list) => (list.some((x) => x.file === photo.file) ? list : photo.first ? [item, ...list] : [...list, item]));
    }
  }

  function choosePot(potId: string | null) {
    const pot = pots.find((p) => p.id === potId);
    // En delt potte står et sted; planten følger med
    if (pot?.zoneId && pot.zoneId !== f.zoneId) {
      setF((p) => ({ ...p, potId, zoneId: pot.zoneId }));
      setZoneFollowedPot(true);
    } else {
      setF((p) => ({ ...p, potId }));
      setZoneFollowedPot(false);
    }
  }

  async function submit() {
    setError(null);
    if (!f.name.trim()) return setError('Planten må ha et navn.');
    if (f.potMode === 'delt' && !f.potId) return setError('Velg hvilken potte planten står i.');
    const schedules: ScheduleInput[] = [];
    for (const t of RECURRING) {
      const s = rec[t];
      const intervalDays = intOrNull(s.interval);
      if (s.enabled && (!intervalDays || intervalDays < 1 || intervalDays > 365)) {
        return setError(`${taskInfo[t].label}: intervallet må være mellom 1 og 365 dager.`);
      }
      // Ugyldig intervall på en avslått oppgave lagres ikke
      const keep = intervalDays && intervalDays >= 1 && intervalDays <= 365 ? intervalDays : null;
      schedules.push({ taskType: t, enabled: s.enabled, intervalDays: keep, ...(s.seasonal && !s.keepSeasonal ? { keepSeasonal: false } : {}) });
    }
    for (const t of ONE_OFF) {
      const s = once[t];
      if (s.enabled && !s.dueOn) return setError(`${taskInfo[t].label}: velg en dato.`);
      schedules.push({ taskType: t, enabled: s.enabled, dueOn: s.dueOn || null });
    }
    const place = placeOf(f);
    const body: PlantFields & { schedules: ScheduleInput[]; logMove?: boolean } = {
      name: f.name.trim(),
      commonName: textOrNull(f.commonName),
      latinName: textOrNull(f.latinName),
      lifespan: f.lifespan,
      ...place,
      hasDrainage: f.potMode === 'egen' ? f.hasDrainage : null,
      soil: textOrNull(f.soil),
      notes: textOrNull(f.notes),
      schedules,
    };

    setSaving(true);
    try {
      let id = plantId;
      if (id) {
        await api(`/plants/${id}`, { method: 'PATCH', body: JSON.stringify({ ...body, logMove }) });
      } else {
        id = (await api<{ id: string }>('/plants', { method: 'POST', body: JSON.stringify(body) })).id;
        // Planten finnes nå; bildefeil skal ikke stoppe resten
        for (const [i, p] of pending.entries()) {
          await uploadPhoto(id, p.file, i === 0).catch(() => setError('Planten ble lagret, men et bilde kunne ikke lastes opp.'));
        }
      }
      await invalidate();
      navigate(`/planter/${id}`, { replace: true });
    } catch (err) {
      setError(errorText(err, 'Klarte ikke å lagre. Prøv igjen.'));
    } finally {
      setSaving(false);
    }
  }

  // «Foreslå plan med AI» (ny plante): fyller intervallene og ompottingsdatoen
  const aiInput = () =>
    f.name.trim() || f.latinName.trim()
      ? { ...placeOf(f), name: f.name.trim() || f.latinName.trim(), commonName: textOrNull(f.commonName), latinName: textOrNull(f.latinName), lifespan: f.lifespan, hasDrainage: f.potMode === 'egen' ? f.hasDrainage : null, soil: textOrNull(f.soil), notes: textOrNull(f.notes) }
      : 'Skriv navnet på planten først.';
  function fillFromAi(p: AiPlan) {
    const r = (enabled: boolean, days: number | null | undefined, old: RecState): RecState => ({ ...old, enabled, interval: days ? String(days) : old.interval });
    setRec((x) => ({
      vanning: r(true, p.wateringIntervalDays, x.vanning),
      gjødsling: r(p.fertilizingIntervalDays !== null, p.fertilizingIntervalDays, x.gjødsling),
      dusjing: r(p.misting.needed, p.misting.intervalDays, x.dusjing),
    }));
    if (p.repottingDate) setOnce((o) => ({ ...o, ompotting: { enabled: true, dueOn: p.repottingDate! } }));
  }

  const sharedPots = pots.map((p) => {
    const loc = locations.find((l) => l.zones.some((z) => z.id === p.zoneId));
    const zone = loc?.zones.find((z) => z.id === p.zoneId);
    return { value: p.id, label: zone ? `${p.name} (${loc!.name} · ${zone.name})` : p.name };
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <BackLink id={plantId} />
      <h1 className="text-3xl font-bold">{data ? 'Rediger plante' : 'Ny plante'}</h1>
      {!data && <IdentifyButtons onApply={applyIdentified} />}

      <Card title="Bilder">
        {plantId ? (
          <PhotoManager plantId={plantId} initial={data!.photos} cover={data!.plant.coverPhotoId} />
        ) : (
          <>
            {pending.length > 0 && (
              <ul className="grid grid-cols-3 gap-2">
                {pending.map((p, i) => (
                  <li key={p.url} className="relative">
                    <img src={p.url} alt="" className="aspect-square w-full rounded-2xl bg-muted object-cover" />
                    {i === 0 && <CoverBadge />}
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(p.url);
                        setPending((list) => list.filter((x) => x !== p));
                      }}
                      aria-label="Fjern bildet"
                      className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full bg-black/50 text-white"
                    >
                      <X size={16} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <PhotoPicker onFiles={(files) => setPending((list) => [...list, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))])} />
            <p className="text-xs text-subtle">Det første bildet blir forsidebilde. Bildene lastes opp når du lagrer.</p>
          </>
        )}
      </Card>

      <Card title="Om planten">
        <TextField
          label="Visningsnavn"
          value={f.name}
          onChange={set('name')}
          required
          placeholder="F.eks. Gullranke i hvit potte"
          hint="Navnet du ser i listene. Bruk det til å skille like planter."
        />
        <TextField label="Art (vanlig navn)" value={f.commonName} onChange={set('commonName')} placeholder="F.eks. Gullranke" hint="Hva slags plante det er." />
        <label className="block text-sm font-medium">
          Latinsk navn
          <input value={f.latinName} onChange={(e) => set('latinName')(e.target.value)} className={`${field} italic`} placeholder="Monstera deliciosa" />
        </label>
        <Segmented
          label="Levetid"
          value={f.lifespan}
          options={[
            ['staude', 'Staude (flerårig)'],
            ['ettårig', 'Ettårig'],
          ]}
          onChange={(v) => set('lifespan')(f.lifespan === v ? null : v)}
        />
      </Card>

      <Card title="Plassering">
        <label className="block text-sm font-medium">
          Sone
          <select
            value={f.zoneId ?? ''}
            onChange={(e) => {
              set('zoneId')(e.target.value || null);
              setZoneFollowedPot(false);
            }}
            className={field}
          >
            <option value="">Uten sone</option>
            {locations.map((l) => (
              <optgroup key={l.id} label={l.name}>
                {l.zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {zoneFollowedPot && <span className="mt-1 block text-xs font-normal text-subtle">Sonen ble satt til der potta står.</span>}
        </label>

        <Segmented<PotMode>
          label="Potte"
          value={f.potMode}
          options={[
            ['egen', 'Egen potte'],
            ['delt', 'Delt potte'],
            ['bakken', 'I bakken'],
          ]}
          onChange={(v) => {
            set('potMode')(v);
            if (v === 'delt' && f.potId) choosePot(f.potId);
          }}
        />
        {f.potMode === 'egen' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Diameter" value={f.potDiameterCm} onChange={set('potDiameterCm')} unit="cm" />
              <SelectField label="Materiale" value={f.potMaterial} options={POT_MATERIALS} onChange={set('potMaterial')} />
            </div>
            <TriState label="Drenering (hull i bunnen)" value={f.hasDrainage} onChange={set('hasDrainage')} />
          </>
        )}
        {f.potMode === 'delt' && (
          <SelectField
            label="Hvilken potte"
            value={f.potId}
            options={sharedPots}
            onChange={choosePot}
            emptyLabel="Velg potte"
            hint={pots.length === 0 ? 'Ingen potter ennå. Legg dem til under Innstillinger → Potter.' : undefined}
          />
        )}
        <label className="block text-sm font-medium">
          Jord
          <input value={f.soil} onChange={(e) => set('soil')(e.target.value)} list="soil-options" maxLength={40} className={field} placeholder="F.eks. Pottejord" />
          <datalist id="soil-options">
            {SOILS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        {(moved || repotted) && (
          <div className="rounded-2xl bg-bg p-3">
            <Toggle
              label={`Før inn i loggen som «${repotted ? 'Ompottet' : 'Flyttet'}»`}
              hint="Slå av hvis du bare retter en feil."
              checked={logMove}
              onChange={setLogMove}
            />
          </div>
        )}
      </Card>

      <Card title="Pleieplan">
        {!data && <AiDraftButton input={aiInput} onPlan={fillFromAi} />}
        <ul className="space-y-3">
          {RECURRING.map((t) => {
            const s = rec[t];
            const Icon = taskInfo[t].icon;
            const upd = (patch: Partial<RecState>) => setRec((r) => ({ ...r, [t]: { ...r[t], ...patch } }));
            return (
              <li key={t} className="space-y-2">
                <Toggle label={taskInfo[t].label} checked={s.enabled} onChange={(enabled) => upd({ enabled })} />
                {s.enabled && (
                  <div className="space-y-2 pb-1">
                    <label className="flex items-center gap-2 text-sm">
                      <Icon size={16} aria-hidden className="shrink-0 text-subtle" />
                      <span className="shrink-0">Hver</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={s.interval}
                        onChange={(e) => upd({ interval: e.target.value })}
                        aria-label={`${taskInfo[t].label}, antall dager`}
                        className="w-20 rounded-2xl bg-bg px-3 py-2 text-base"
                      />
                      <span className="-ml-1.5">. dag</span>
                    </label>
                    {t === 'dusjing' && (
                      <p className="text-xs text-subtle">Foreslås bare inne når luften er tørr: lav luftfuktighet i sonen, eller normal i fyringssesongen.</p>
                    )}
                    {s.seasonal && s.seasonal.length > 0 && (
                      <div className="rounded-2xl bg-bg p-3">
                        <Toggle
                          label="Bruk sesongvariasjon"
                          hint={s.keepSeasonal ? seasonalText(s.seasonal) : 'Intervallet over gjelder hele året.'}
                          checked={s.keepSeasonal}
                          onChange={(keepSeasonal) => upd({ keepSeasonal })}
                        />
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="space-y-3 border-t border-muted pt-3">
          <p className="text-sm text-subtle">Engangsoppgaver (valgfritt)</p>
          {ONE_OFF.map((t) => {
            const s = once[t];
            const upd = (patch: Partial<OneOffState>) => setOnce((o) => ({ ...o, [t]: { ...o[t], ...patch } }));
            return (
              <div key={t} className="space-y-2">
                <Toggle label={taskInfo[t].label} checked={s.enabled} onChange={(enabled) => upd({ enabled })} />
                {s.enabled && (
                  <label className="block text-sm font-medium">
                    Dato
                    <input type="date" value={s.dueOn} min={localToday()} onChange={(e) => upd({ dueOn: e.target.value })} className={field} />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Notater">
        <TextArea label="Notater" value={f.notes} onChange={set('notes')} />
      </Card>

      {error && (
        <p role="alert" className="rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
          {error}
        </p>
      )}
      {/* Fast over bunnmenyen, Lagre på tommelsiden */}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 -mx-4 bg-bg/95 px-4 py-2 backdrop-blur">
        <div className={`flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
          <Link to={plantId ? `/planter/${plantId}` : '/planter'} className="flex min-h-12 flex-1 items-center justify-center rounded-full bg-muted font-medium">
            Avbryt
          </Link>
          <button type="submit" disabled={saving} className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-60">
            {saving ? 'Lagrer …' : data ? 'Lagre' : 'Legg til plante'}
          </button>
        </div>
      </div>
    </form>
  );
}

function CoverBadge() {
  return (
    <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded-full bg-primary px-2 text-xs text-on-primary">
      <Star size={11} aria-hidden /> Forside
    </span>
  );
}

/** «Ta bilde» åpner kameraet på mobil; «Velg bilde» åpner galleriet */
function PhotoPicker({ onFiles, busy }: { onFiles: (files: File[]) => void; busy?: boolean }) {
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (files.length) onFiles(files);
  };
  const left = useHandedness() === 'left';
  const btn = `flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-muted px-3 text-sm font-medium whitespace-nowrap ${busy ? 'pointer-events-none opacity-60' : ''}`;
  // «Ta bilde» (mest brukt) nærmest tommelen
  return (
    <div className="space-y-1">
      <div className={`flex gap-2 ${left ? '' : 'flex-row-reverse'}`}>
        <label className={btn}>
          <Camera size={18} aria-hidden /> Ta bilde
          <input type="file" accept="image/*" capture="environment" onChange={pick} className="sr-only" />
        </label>
        <label className={btn}>
          <ImagePlus size={18} aria-hidden /> Velg bilde
          <input type="file" accept="image/*" multiple onChange={pick} className="sr-only" />
        </label>
      </div>
      {busy && <p className="text-sm text-subtle">Laster opp …</p>}
    </div>
  );
}

/** Redigering: bilder lastes opp, settes som forside og slettes med en gang (ikke ved Lagre) */
function PhotoManager({ plantId, initial, cover: initialCover }: { plantId: string; initial: { id: string }[]; cover: string | null }) {
  const invalidate = useInvalidatePlant();
  const left = useHandedness() === 'left';
  const [list, setList] = useState(initial.map((p) => p.id));
  const [cover, setCoverState] = useState(initialCover);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(fn: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      invalidate();
    } catch (err) {
      setError(errorText(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  const upload = (files: File[]) =>
    run(async () => {
      for (const file of files) {
        const r = await uploadPhoto(plantId, file);
        setList((l) => [r.id, ...l]);
        if (r.cover) setCoverState(r.id);
      }
    }, 'Klarte ikke å laste opp bildet.');

  const close = () => {
    setOpen(null);
    setConfirmDelete(false);
  };

  return (
    <>
      {list.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2">
          {list.map((id) => (
            <li key={id} className="relative">
              <button type="button" onClick={() => setOpen(id)} className="block w-full" aria-label="Valg for bildet">
                <img src={`/api/photos/${id}/512`} alt="" loading="lazy" className="aspect-square w-full rounded-2xl bg-muted object-cover" />
              </button>
              {id === cover && <CoverBadge />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-subtle">Ingen bilder ennå.</p>
      )}
      <PhotoPicker onFiles={upload} busy={busy} />
      {error && (
        <p role="alert" className="rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
          {error}
        </p>
      )}

      {open && (
        <BottomSheet title="Bilde" onClose={close}>
          <img src={`/api/photos/${open}/512`} alt="" className="mx-auto max-h-[45dvh] rounded-2xl object-contain" />
          {confirmDelete ? (
            <>
              <p className="mt-4 text-sm">Slette bildet? Det kan ikke angres.</p>
              <div className={`mt-3 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
                <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
                  Tilbake
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const r = await deletePhoto(plantId, open);
                      setList((l) => l.filter((x) => x !== open));
                      setCoverState(r.coverPhotoId);
                      close();
                    }, 'Klarte ikke å slette bildet.')
                  }
                  className="min-h-12 flex-[2] rounded-full bg-alert font-semibold text-alert-bg"
                >
                  Slett bildet
                </button>
              </div>
            </>
          ) : (
            <div className={`mt-4 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-full bg-alert-bg font-medium text-alert"
              >
                <Trash2 size={16} aria-hidden /> Slett
              </button>
              <button
                type="button"
                disabled={busy || open === cover}
                onClick={() =>
                  run(async () => {
                    await setCover(plantId, open);
                    setCoverState(open);
                    close();
                  }, 'Klarte ikke å sette forsidebilde.')
                }
                className="flex min-h-12 flex-[2] items-center justify-center gap-1 rounded-full bg-primary font-semibold text-on-primary disabled:opacity-60"
              >
                <Star size={16} aria-hidden /> {open === cover ? 'Er forsidebilde' : 'Bruk som forside'}
              </button>
            </div>
          )}
        </BottomSheet>
      )}
    </>
  );
}
