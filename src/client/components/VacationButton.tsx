import { Plane } from 'lucide-react';
import { useHandedness } from '../lib/hooks';
import { usePlantVacation, type PlantDetail } from '../lib/plants';

/** «Ferie / vanningssystem» på plantesiden: ingen vanning på I dag mens den er på */
export function VacationButton({ data }: { data: PlantDetail }) {
  const left = useHandedness() === 'left';
  const { plant: p, pot } = data;
  const mutation = usePlantVacation(p.id);
  const on = mutation.isPending ? !!mutation.variables : p.onVacation;
  return (
    <div className={`flex flex-col gap-1 ${left ? 'items-start' : 'items-end'}`}>
      <button
        role="switch"
        aria-checked={on}
        disabled={mutation.isPending}
        onClick={() => mutation.mutate(!on)}
        className={`flex min-h-11 items-center gap-1.5 rounded-full pr-4 pl-3 text-sm font-medium ${on ? 'bg-primary text-on-primary' : 'bg-surface'}`}
      >
        <Plane size={18} aria-hidden />
        Ferie / vanningssystem: {on ? 'på' : 'av'}
      </button>
      {pot?.onVacation && !on && <p className="text-sm text-subtle">Potta «{pot.name}» er på ferie, så vanning er skjult uansett.</p>}
      {mutation.isError && <p className="text-sm text-alert">Kunne ikke lagre. Prøv igjen.</p>}
    </div>
  );
}
