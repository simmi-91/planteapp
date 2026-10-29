import { Star } from 'lucide-react';
import { useState } from 'react';
import { useSettings, useUpdateSettings } from '../../lib/hooks';
import {
  FERT_COMPOSITIONS,
  FERT_RELEASE,
  FERT_ROLES,
  FERT_TYPES,
  intOrNull,
  str,
  textOrNull,
  useAllFertilizers,
  useSave,
  type FertilizerFull,
  type FertilizerInput,
} from '../../lib/inventory';
import { field, FormSheet, LoadState, NumberField, plural, SelectField, SubPageHeader, TextArea, TextField, Toggle, useConfirmDelete } from './common';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function FertilizersPage() {
  const ferts = useAllFertilizers();
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const [sheet, setSheet] = useState<{ item?: FertilizerFull } | null>(null);
  const defaultId = settings.data?.defaultFertilizerId ?? null;
  const list = ferts.data ?? [];
  // Aktive først, så inaktive (dempet)
  const sorted = [...list.filter((f) => f.active), ...list.filter((f) => !f.active)];

  return (
    <section className="space-y-5">
      <SubPageHeader title="Gjødsel" addLabel="Ny gjødsel" onAdd={() => setSheet({})} />

      {!ferts.data ? (
        <LoadState query={ferts} />
      ) : (
        <>
          <div className="space-y-2 rounded-3xl bg-surface p-4">
            <label className="block font-semibold">
              Standardgjødsel
              <select
                value={defaultId ?? ''}
                onChange={(e) => updateSettings.mutate({ defaultFertilizerId: e.target.value || null })}
                className={`${field} font-normal`}
              >
                <option value="">Ingen</option>
                {list
                  .filter((f) => f.active || f.id === defaultId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </label>
            <p className="text-sm text-subtle">Brukes når du krysser av gjødsling uten å velge gjødsel.</p>
          </div>

          {list.length === 0 ? (
            <LoadState query={ferts} empty="Ingen gjødsel ennå." />
          ) : (
            <ul className="divide-y divide-muted rounded-3xl bg-surface px-4">
              {sorted.map((f) => (
                <li key={f.id} className={f.active ? '' : 'opacity-55'}>
                  <button onClick={() => setSheet({ item: f })} className="block w-full min-w-0 py-3 text-left">
                    <p className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{f.name}</span>
                      {f.id === defaultId && (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary px-2 text-xs text-on-primary">
                          <Star size={11} aria-hidden /> Standard
                        </span>
                      )}
                      {!f.active && <span className="shrink-0 rounded-full bg-muted px-2 text-xs">Inaktiv</span>}
                    </p>
                    <p className="truncate text-sm text-subtle">
                      {[capitalize(f.type), f.npk && `NPK ${f.npk}`, f.role, f.minIntervalDays && `min. ${f.minIntervalDays} d mellom`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {f.quantityNote && <p className="truncate text-sm text-subtle">{f.quantityNote}</p>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {sheet && <FertilizerSheet key={sheet.item?.id ?? 'ny'} item={sheet.item} onClose={() => setSheet(null)} />}
    </section>
  );
}

function FertilizerSheet({ item, onClose }: { item?: FertilizerFull; onClose: () => void }) {
  const save = useSave('fertilizers');
  const del = useConfirmDelete(onClose);
  const [f, setF] = useState({
    name: item?.name ?? '',
    type: item?.type ?? 'flytende',
    composition: item?.composition ?? null,
    npk: item?.npk ?? '',
    role: item?.role ?? null,
    releaseSpeed: item?.releaseSpeed ?? null,
    minIntervalDays: str(item?.minIntervalDays),
    frequency: item?.frequency ?? '',
    dose: item?.dose ?? '',
    usage: item?.usage ?? '',
    bestFor: item?.bestFor ?? '',
    avoidFor: item?.avoidFor ?? '',
    warnings: item?.warnings ?? '',
    quantityNote: item?.quantityNote ?? '',
    active: item?.active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  function submit() {
    if (!f.name.trim()) return setError('Gjødselen må ha et navn.');
    const body: FertilizerInput = {
      ...f,
      name: f.name.trim(),
      npk: textOrNull(f.npk),
      minIntervalDays: intOrNull(f.minIntervalDays),
      frequency: textOrNull(f.frequency),
      dose: textOrNull(f.dose),
      usage: textOrNull(f.usage),
      bestFor: textOrNull(f.bestFor),
      avoidFor: textOrNull(f.avoidFor),
      warnings: textOrNull(f.warnings),
      quantityNote: textOrNull(f.quantityNote),
    };
    save.mutate(item ? { method: 'PATCH', path: `/fertilizers/${item.id}`, body } : { method: 'POST', path: '/fertilizers', body }, {
      onSuccess: onClose,
      onError: () => setError('Klarte ikke å lagre. Prøv igjen.'),
    });
  }

  function remove() {
    if (!item) return;
    const setInactive = async () => {
      if (item.active) await save.mutateAsync({ method: 'PATCH', path: `/fertilizers/${item.id}`, body: { active: false } });
    };
    const usedMsg = (n: number) => (
      <>
        <p>
          «{item.name}» er brukt {plural(n, 'gang', 'ganger')} i loggen og kan ikke slettes.
        </p>
        <p>{item.active ? 'Sett den inaktiv i stedet, så vises den ikke i valglistene.' : 'Den er allerede inaktiv.'}</p>
      </>
    );
    const label = item.active ? 'Sett inaktiv' : 'Lukk';
    // Brukt i loggen: rett til forslaget om å sette den inaktiv
    if (item.usedCount > 0) return del.ask({ message: usedMsg(item.usedCount), label, danger: false, remove: setInactive });
    del.ask({
      message: <p>Slette «{item.name}»?</p>,
      remove: () => save.mutateAsync({ method: 'DELETE', path: `/fertilizers/${item.id}` }),
      on409: (b) => ({
        message: usedMsg(Number(b.usedCount)),
        label,
        action: async () => {
          await setInactive();
          onClose();
        },
      }),
    });
  }

  return (
    <FormSheet
      title={item ? 'Endre gjødsel' : 'Ny gjødsel'}
      onClose={onClose}
      onSubmit={submit}
      onDelete={item ? remove : undefined}
      saving={save.isPending}
      error={error}
      confirm={del.node}
    >
      <TextField label="Navn" value={f.name} onChange={set('name')} required />
      <Toggle label="Aktiv" hint="Inaktiv gjødsel vises ikke når du gjødsler" checked={f.active} onChange={set('active')} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Type" value={f.type} options={FERT_TYPES} onChange={(v) => v && set('type')(v)} required />
        <SelectField label="Sammensetning" value={f.composition} options={FERT_COMPOSITIONS} onChange={set('composition')} />
        <TextField label="NPK" value={f.npk} onChange={set('npk')} placeholder="7-1-5" />
        <SelectField label="Rolle" value={f.role} options={FERT_ROLES} onChange={set('role')} />
        <SelectField label="Frigjøring" value={f.releaseSpeed} options={FERT_RELEASE} onChange={set('releaseSpeed')} />
        <NumberField label="Min. intervall" value={f.minIntervalDays} onChange={set('minIntervalDays')} unit="dager" />
      </div>
      <TextArea label="Hyppighet" value={f.frequency} onChange={set('frequency')} />
      <TextArea label="Dose" value={f.dose} onChange={set('dose')} />
      <TextArea label="Bruk" value={f.usage} onChange={set('usage')} />
      <TextArea label="Best for" value={f.bestFor} onChange={set('bestFor')} hint="Én per linje" />
      <TextArea label="Unngå for" value={f.avoidFor} onChange={set('avoidFor')} hint="Én per linje" />
      <TextArea label="Advarsler" value={f.warnings} onChange={set('warnings')} />
      <TextArea label="Mengdenotat" value={f.quantityNote} onChange={set('quantityNote')} hint="F.eks. «Snart tom»" />
    </FormSheet>
  );
}
