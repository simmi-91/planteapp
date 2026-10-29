import { Palmtree } from 'lucide-react';
import { useState } from 'react';
import {
  decimal,
  intOrNull,
  numOrNull,
  POT_MATERIALS,
  str,
  useLocations,
  usePots,
  useSave,
  type Pot,
  type PotInput,
} from '../../lib/inventory';
import { field, FormSheet, LoadState, NumberField, plural, SelectField, SubPageHeader, TextField, Toggle, TriState, useConfirmDelete } from './common';

export function PotsPage() {
  const pots = usePots();
  const locations = useLocations().data ?? [];
  const [sheet, setSheet] = useState<{ item?: Pot } | null>(null);
  const zoneName = new Map(locations.flatMap((l) => l.zones.map((z) => [z.id, `${l.name} · ${z.name}`] as const)));

  return (
    <section className="space-y-5">
      <SubPageHeader title="Potter" addLabel="Ny potte" onAdd={() => setSheet({})} />
      <p className="text-sm text-subtle">Potter som flere planter deler, f.eks. en plantekasse eller en stor bøtte.</p>

      {!pots.data ? (
        <LoadState query={pots} />
      ) : pots.data.length === 0 ? (
        <LoadState query={pots} empty="Ingen potter ennå." />
      ) : (
        <ul className="divide-y divide-muted rounded-3xl bg-surface px-4">
          {pots.data.map((p) => {
            const details = [
              p.sizeLiters && `${decimal(p.sizeLiters)} l`,
              p.diameterCm != null && `Ø ${p.diameterCm} cm`,
              p.material,
              p.hasDrainage === true && 'drenering',
              p.hasDrainage === false && 'uten drenering',
            ].filter(Boolean);
            return (
              <li key={p.id}>
                <button onClick={() => setSheet({ item: p })} className="block w-full min-w-0 py-3 text-left">
                  <p className="flex items-center gap-1.5">
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="shrink-0 rounded-full bg-muted px-2 text-xs">{plural(p.plantCount, 'plante', 'planter')}</span>
                    {p.onVacation && (
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-accent px-2 text-xs">
                        <Palmtree size={12} aria-hidden /> Ferie
                      </span>
                    )}
                  </p>
                  <p className="truncate text-sm text-subtle">{(p.zoneId && zoneName.get(p.zoneId)) || 'Uten sone'}</p>
                  {details.length > 0 && <p className="truncate text-sm text-subtle">{details.join(' · ')}</p>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {sheet && <PotSheet key={sheet.item?.id ?? 'ny'} item={sheet.item} onClose={() => setSheet(null)} />}
    </section>
  );
}

function PotSheet({ item, onClose }: { item?: Pot; onClose: () => void }) {
  const save = useSave('pots');
  const locations = useLocations().data ?? [];
  const del = useConfirmDelete(onClose);
  const [f, setF] = useState({
    name: item?.name ?? '',
    zoneId: item?.zoneId ?? null,
    sizeLiters: decimal(item?.sizeLiters ?? null) ?? '',
    diameterCm: str(item?.diameterCm),
    material: item?.material ?? null,
    hasDrainage: item?.hasDrainage ?? null,
    onVacation: item?.onVacation ?? false,
  });
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  function submit() {
    if (!f.name.trim()) return setError('Potta må ha et navn.');
    const body: PotInput = { ...f, name: f.name.trim(), sizeLiters: numOrNull(f.sizeLiters), diameterCm: intOrNull(f.diameterCm) };
    save.mutate(item ? { method: 'PATCH', path: `/pots/${item.id}`, body } : { method: 'POST', path: '/pots', body }, {
      onSuccess: onClose,
      onError: () => setError('Klarte ikke å lagre. Sjekk tallene og prøv igjen.'),
    });
  }

  function remove() {
    if (!item) return;
    const path = `/pots/${item.id}`;
    const used = item.plantCount > 0;
    const usedMsg = (n: number) => <p>{plural(n, 'plante', 'planter')} står i potta. De mister potta, men beholder sonen.</p>;
    del.ask({
      message: (
        <>
          <p>Slette potta «{item.name}»?</p>
          {used && usedMsg(item.plantCount)}
        </>
      ),
      label: used ? 'Slett likevel' : 'Slett',
      remove: () => save.mutateAsync({ method: 'DELETE', path: used ? `${path}?force=1` : path }),
      on409: (b) => ({
        message: usedMsg(Number(b.plants)),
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
      title={item ? 'Endre potte' : 'Ny potte'}
      onClose={onClose}
      onSubmit={submit}
      onDelete={item ? remove : undefined}
      saving={save.isPending}
      error={error}
      confirm={del.node}
    >
      <TextField label="Navn" value={f.name} onChange={set('name')} required placeholder="F.eks. Plantekasse" />
      <label className="block text-sm font-medium">
        Sone
        <select value={f.zoneId ?? ''} onChange={(e) => set('zoneId')(e.target.value || null)} className={field}>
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
      </label>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Størrelse" value={f.sizeLiters} onChange={set('sizeLiters')} decimals unit="liter" />
        <NumberField label="Diameter" value={f.diameterCm} onChange={set('diameterCm')} unit="cm" />
      </div>
      <SelectField label="Materiale" value={f.material} options={POT_MATERIALS} onChange={set('material')} />
      <TriState label="Drenering (hull i bunnen)" value={f.hasDrainage} onChange={set('hasDrainage')} />
      <Toggle label="Ferie" checked={f.onVacation} onChange={set('onVacation')} />
    </FormSheet>
  );
}
