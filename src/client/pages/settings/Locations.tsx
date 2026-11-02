import { ClimateCard } from '../../components/ClimateCard';
import { Home, Plus, Sun, TreePine } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActionRow } from '../../components';
import { lightCategory, typicalLux } from '../../../shared/light';
import { addReading, lightReadingsKey, useLightReadings, type NewReading } from '../../lib/lightReadings';
import { LightLog } from '../../components/LightLog';
import { LightMeter, type LightReading } from '../../components/LightMeter';
import {
  decimal,
  HUMIDITY,
  intOrNull,
  LIGHT_LEVELS,
  moved,
  numOrNull,
  str,
  textOrNull,
  useLocations,
  usePots,
  useReorder,
  useSave,
  WINDOW_DIRECTIONS,
  type Location,
  type Zone,
  type ZoneInput,
} from '../../lib/inventory';
import {
  FormSheet,
  LoadState,
  MoveButtons,
  NumberField,
  plural,
  SelectField,
  SubPageHeader,
  TextArea,
  TextField,
  Toggle,
  useConfirmDelete,
} from './common';

type Sheet = { kind: 'location'; item?: Location } | { kind: 'zone'; locationId: string; item?: Zone } | null;

const lightLabel: Record<(typeof LIGHT_LEVELS)[number], string> = {
  mørkt: 'Mørkt',
  skygge: 'Skygge',
  indirekte: 'Indirekte lys',
  sol: 'Direkte sol',
};

function zoneSummary(z: Zone) {
  const parts = [
    z.lightLevel && lightLabel[z.lightLevel],
    z.windowDirection && `vindu ${z.windowDirection}`,
    z.humidity && `${z.humidity} fuktighet`,
    z.hasGrowLight && (z.growLightHours ? `vekstlys ${z.growLightHours} t` : 'vekstlys'),
    z.hasHeatMat && 'varmematte',
    z.nearHeatSource && 'nær varmekilde',
    z.isRainExposed && 'regnutsatt',
  ];
  return parts.filter(Boolean).join(' · ');
}

export function LocationsPage() {
  const locations = useLocations();
  const reorder = useReorder();
  const [sheet, setSheet] = useState<Sheet>(null);
  const list = locations.data ?? [];
  const close = () => setSheet(null);

  return (
    <section className="space-y-5">
      <SubPageHeader title="Steder og soner" addLabel="Nytt sted" onAdd={() => setSheet({ kind: 'location' })} />
      <p className="text-sm text-subtle">Et sted er et rom eller en balkong. Soner er plassene i stedet, f.eks. «Vindu vest».</p>

      {!locations.data ? (
        <LoadState query={locations} />
      ) : list.length === 0 ? (
        <LoadState query={locations} empty="Ingen steder ennå." />
      ) : (
        list.map((loc, i) => (
          <div key={loc.id} className="rounded-3xl bg-surface p-4">
            <ActionRow
              actions={
                <MoveButtons
                  label={loc.name}
                  first={i === 0}
                  last={i === list.length - 1}
                  onMove={(dir) => {
                    const ids = moved(list.map((l) => l.id), i, dir);
                    if (ids) reorder.mutate({ kind: 'locations', ids });
                  }}
                />
              }
            >
              <button onClick={() => setSheet({ kind: 'location', item: loc })} className="block w-full min-w-0 text-left">
                <h2 className="flex items-center gap-1.5 font-semibold">
                  {loc.isOutdoor ? <TreePine size={16} aria-hidden /> : <Home size={16} aria-hidden />}
                  <span className="truncate">{loc.name}</span>
                </h2>
                <p className="truncate text-sm text-subtle">
                  {[
                    loc.isOutdoor ? 'Ute' : 'Inne',
                    loc.tempSummerAvg && `sommer ${decimal(loc.tempSummerAvg)} °C`,
                    loc.tempWinterAvg && `vinter ${decimal(loc.tempWinterAvg)} °C`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </button>
            </ActionRow>

            <ul className="mt-3 space-y-1 border-t border-muted pt-2">
              {loc.zones.map((z, j) => (
                <li key={z.id}>
                  <ActionRow
                    actions={
                      <MoveButtons
                        label={z.name}
                        first={j === 0}
                        last={j === loc.zones.length - 1}
                        onMove={(dir) => {
                          const ids = moved(loc.zones.map((x) => x.id), j, dir);
                          if (ids) reorder.mutate({ kind: 'zones', ids });
                        }}
                      />
                    }
                  >
                    <button
                      onClick={() => setSheet({ kind: 'zone', locationId: loc.id, item: z })}
                      className="block min-h-11 w-full min-w-0 py-1 text-left"
                    >
                      <p className="flex items-center gap-1.5">
                        <Sun size={14} aria-hidden className="shrink-0 text-subtle" />
                        <span className="truncate font-medium">{z.name}</span>
                        <span className="shrink-0 rounded-full bg-muted px-2 text-xs">{plural(z.plantCount, 'plante', 'planter')}</span>
                      </p>
                      {zoneSummary(z) && <p className="truncate text-sm text-subtle">{zoneSummary(z)}</p>}
                    </button>
                  </ActionRow>
                </li>
              ))}
              {loc.zones.length === 0 && <li className="py-1 text-sm text-subtle">Ingen soner ennå.</li>}
            </ul>
            <ActionRow
              actions={
                <button
                  onClick={() => setSheet({ kind: 'zone', locationId: loc.id })}
                  className="flex min-h-10 items-center gap-1 rounded-full bg-muted px-3 text-sm"
                >
                  <Plus size={16} aria-hidden /> Ny sone
                </button>
              }
            >
              <span />
            </ActionRow>
            <ClimateCard location={loc} variant="chart" />
          </div>
        ))
      )}

      {sheet?.kind === 'location' && <LocationSheet key={sheet.item?.id ?? 'ny'} item={sheet.item} onClose={close} />}
      {sheet?.kind === 'zone' && (
        <ZoneSheet key={sheet.item?.id ?? 'ny'} locationId={sheet.locationId} item={sheet.item} onClose={close} />
      )}
    </section>
  );
}

function LocationSheet({ item, onClose }: { item?: Location; onClose: () => void }) {
  const save = useSave('places');
  const pots = usePots().data ?? [];
  const del = useConfirmDelete(onClose);
  const [f, setF] = useState({
    name: item?.name ?? '',
    description: item?.description ?? '',
    isOutdoor: item?.isOutdoor ?? false,
    tempSummerAvg: decimal(item?.tempSummerAvg ?? null) ?? '',
    tempWinterAvg: decimal(item?.tempWinterAvg ?? null) ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  function submit() {
    if (!f.name.trim()) return setError('Stedet må ha et navn.');
    const body = {
      name: f.name.trim(),
      description: textOrNull(f.description),
      isOutdoor: f.isOutdoor,
      tempSummerAvg: numOrNull(f.tempSummerAvg),
      tempWinterAvg: numOrNull(f.tempWinterAvg),
    };
    save.mutate(item ? { method: 'PATCH', path: `/locations/${item.id}`, body } : { method: 'POST', path: '/locations', body }, {
      onSuccess: onClose,
      onError: () => setError('Klarte ikke å lagre. Prøv igjen.'),
    });
  }

  function remove() {
    if (!item) return;
    const zoneIds = new Set(item.zones.map((z) => z.id));
    const plants = item.zones.reduce((n, z) => n + z.plantCount, 0);
    const potCount = pots.filter((p) => p.zoneId && zoneIds.has(p.zoneId)).length;
    const used = plants > 0 || potCount > 0;
    const usedText = (pl: number, po: number) =>
      [pl && plural(pl, 'plante', 'planter'), po && plural(po, 'potte', 'potter')].filter(Boolean).join(' og ');
    const path = `/locations/${item.id}`;
    del.ask({
      message: (
        <>
          <p>
            Slette «{item.name}»{item.zones.length ? ` og ${plural(item.zones.length, 'sone', 'soner')}` : ''}?
          </p>
          {used && <p>{usedText(plants, potCount)} står her. De blir stående uten sone.</p>}
        </>
      ),
      label: used ? 'Slett likevel' : 'Slett',
      remove: () => save.mutateAsync({ method: 'DELETE', path: used ? `${path}?force=1` : path }),
      on409: (b) => ({
        message: <p>{usedText(Number(b.plants), Number(b.pots))} står her (også arkiverte). De blir stående uten sone.</p>,
        label: 'Slett likevel',
        danger: true,
        action: async () => {
          await save.mutateAsync({ method: 'DELETE', path: `${path}?force=1` });
          onClose();
        },
      }),
    });
  }

  return (
    <FormSheet
      title={item ? 'Endre sted' : 'Nytt sted'}
      onClose={onClose}
      onSubmit={submit}
      onDelete={item ? remove : undefined}
      saving={save.isPending}
      error={error}
      confirm={del.node}
    >
      <TextField label="Navn" value={f.name} onChange={set('name')} required placeholder="F.eks. Stue" />
      <Toggle label="Ute" hint="Brukes til frost- og regnvarsel" checked={f.isOutdoor} onChange={set('isOutdoor')} />
      <TextArea label="Beskrivelse" value={f.description} onChange={set('description')} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Snittemp. sommer" value={f.tempSummerAvg} onChange={set('tempSummerAvg')} decimals unit="°C" />
        <NumberField label="Snittemp. vinter" value={f.tempWinterAvg} onChange={set('tempWinterAvg')} decimals unit="°C" />
      </div>
    </FormSheet>
  );
}

function ZoneSheet({ locationId, item, onClose }: { locationId: string; item?: Zone; onClose: () => void }) {
  const save = useSave('places');
  const pots = usePots().data ?? [];
  const del = useConfirmDelete(onClose);
  const [f, setF] = useState({
    name: item?.name ?? '',
    description: item?.description ?? '',
    lightLevel: item?.lightLevel ?? null,
    windowDirection: item?.windowDirection ?? null,
    distanceToWindowCm: str(item?.distanceToWindowCm),
    luxSummer: str(item?.luxSummer),
    luxWinter: str(item?.luxWinter),
    humidity: item?.humidity ?? null,
    isRainExposed: item?.isRainExposed ?? false,
    hasGrowLight: item?.hasGrowLight ?? false,
    growLightHours: str(item?.growLightHours),
    hasHeatMat: item?.hasHeatMat ?? false,
    nearHeatSource: item?.nearHeatSource ?? false,
  });
  const [error, setError] = useState<string | null>(null);
  const [meter, setMeter] = useState(false);
  const qc = useQueryClient();
  const readings = useLightReadings(item?.id);
  // Målinger gjort i en ny sone lagres når sonen er opprettet
  const [pending, setPending] = useState<NewReading[]>([]);
  const set = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  function submit() {
    if (!f.name.trim()) return setError('Sonen må ha et navn.');
    const hours = intOrNull(f.growLightHours);
    if (hours != null && (hours < 0 || hours > 24)) return setError('Vekstlys må være mellom 0 og 24 timer.');
    const body: ZoneInput = {
      ...f,
      name: f.name.trim(),
      description: textOrNull(f.description),
      distanceToWindowCm: intOrNull(f.distanceToWindowCm),
      luxSummer: intOrNull(f.luxSummer),
      luxWinter: intOrNull(f.luxWinter),
      growLightHours: f.hasGrowLight ? hours : null,
    };
    save.mutate(
      item ? { method: 'PATCH', path: `/zones/${item.id}`, body } : { method: 'POST', path: `/locations/${locationId}/zones`, body },
      {
        onSuccess: (data) => {
          const id = (data as { id?: string } | undefined)?.id;
          if (!item && id && pending.length) void Promise.all(pending.map((r) => addReading(id, r))).catch(() => {}).finally(onClose);
          else onClose();
        },
        onError: () => setError('Klarte ikke å lagre. Sjekk tallene og prøv igjen.'),
      },
    );
  }

  /** Logger målingen og setter Lys og lux til typisk verdi for sesongen (medianen av målingene) */
  function saveReading(r: LightReading) {
    setMeter(false);
    const entry: NewReading = { lux: r.lux, lightLevel: r.lightLevel, method: r.method, measuredAt: new Date().toISOString() };
    const typical = typicalLux([...(readings.data ?? []), ...pending, entry], r.field) ?? { lux: r.lux };
    setF((p) => ({ ...p, lightLevel: lightCategory(typical.lux), [r.field]: String(typical.lux) }));
    if (item) addReading(item.id, entry).then(() => qc.invalidateQueries({ queryKey: lightReadingsKey(item.id) }));
    else setPending((list) => [...list, entry]);
  }

  function remove() {
    if (!item) return;
    const potCount = pots.filter((p) => p.zoneId === item.id).length;
    const used = item.plantCount > 0 || potCount > 0;
    const usedText = (pl: number, po: number) =>
      [pl && plural(pl, 'plante', 'planter'), po && plural(po, 'potte', 'potter')].filter(Boolean).join(' og ');
    const path = `/zones/${item.id}`;
    del.ask({
      message: (
        <>
          <p>Slette sonen «{item.name}»?</p>
          {used && <p>{usedText(item.plantCount, potCount)} står her. De blir stående uten sone.</p>}
        </>
      ),
      label: used ? 'Slett likevel' : 'Slett',
      remove: () => save.mutateAsync({ method: 'DELETE', path: used ? `${path}?force=1` : path }),
      on409: (b) => ({
        message: <p>{usedText(Number(b.plants), Number(b.pots))} står her (også arkiverte). De blir stående uten sone.</p>,
        label: 'Slett likevel',
        danger: true,
        action: async () => {
          await save.mutateAsync({ method: 'DELETE', path: `${path}?force=1` });
          onClose();
        },
      }),
    });
  }

  return (
    <FormSheet
      title={item ? 'Endre sone' : 'Ny sone'}
      onClose={onClose}
      onSubmit={submit}
      onDelete={item ? remove : undefined}
      saving={save.isPending}
      error={error}
      confirm={
        del.node ??
        (meter ? (
          <LightMeter
            onClose={() => setMeter(false)}
            onUse={saveReading}
          />
        ) : undefined)
      }
    >
      <TextField label="Navn" value={f.name} onChange={set('name')} required placeholder="F.eks. Vindu vest" />
      <TextArea label="Beskrivelse" value={f.description} onChange={set('description')} />
      <SelectField
        label="Lys"
        value={f.lightLevel}
        options={LIGHT_LEVELS.map((l) => ({ value: l, label: lightLabel[l] }))}
        onChange={set('lightLevel')}
      />
      <ActionRow
        actions={
          <button type="button" onClick={() => setMeter(true)} className="flex min-h-11 items-center gap-1.5 rounded-full bg-muted pr-4 pl-3 text-sm font-medium">
            <Sun size={18} aria-hidden /> Mål lys
          </button>
        }
      >
        <span className="text-xs text-subtle">Eller mål med kameraet</span>
      </ActionRow>
      <LightLog zoneId={item?.id} pending={pending.length} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Vindusretning" value={f.windowDirection} options={WINDOW_DIRECTIONS} onChange={set('windowDirection')} />
        <NumberField label="Avstand til vindu" value={f.distanceToWindowCm} onChange={set('distanceToWindowCm')} unit="cm" />
        <NumberField label="Lux sommer" value={f.luxSummer} onChange={set('luxSummer')} />
        <NumberField label="Lux vinter" value={f.luxWinter} onChange={set('luxWinter')} />
      </div>
      <SelectField
        label="Luftfuktighet"
        value={f.humidity}
        options={HUMIDITY}
        onChange={set('humidity')}
        hint="Styrer dusjing: ved lav luftfuktighet får planter som liker fuktig luft oftere dusjing, ved høy sjeldnere."
      />
      <Toggle label="Regnutsatt" hint="Planter her får regn på seg" checked={f.isRainExposed} onChange={set('isRainExposed')} />
      <Toggle label="Vekstlys" checked={f.hasGrowLight} onChange={set('hasGrowLight')} />
      {f.hasGrowLight && <NumberField label="Vekstlys per dag" value={f.growLightHours} onChange={set('growLightHours')} unit="timer" />}
      <Toggle label="Varmematte" checked={f.hasHeatMat} onChange={set('hasHeatMat')} />
      <Toggle label="Nær varmekilde" hint="F.eks. ovn eller radiator" checked={f.nearHeatSource} onChange={set('nearHeatSource')} />
    </FormSheet>
  );
}
