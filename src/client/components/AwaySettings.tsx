import { Plane } from 'lucide-react';
import { useState } from 'react';
import { useHandedness, useSettings, useUpdateSettings } from '../lib/hooks';
import { localToday, relativeDay } from '../lib/tasks';

/** «Borte»: fra/til-dato for hele hjemmet. Ingen vanning, gjødsling eller dusjing på I dag, og ingen daglig varsel. */
export function AwaySettings() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const left = useHandedness() === 'left';
  const today = localToday();
  const { awayFrom, awayUntil } = settings.data ?? { awayFrom: null, awayUntil: null };
  const [from, setFrom] = useState<string | null>(null);
  const [until, setUntil] = useState<string | null>(null);
  const f = from ?? awayFrom ?? today;
  const u = until ?? awayUntil ?? '';
  const valid = !!u && u >= f && u >= today;
  const active = !!awayFrom && !!awayUntil && awayUntil >= today;
  const field = 'mt-1 block w-full rounded-2xl bg-bg px-3 py-2.5 text-base';

  return (
    <div className="space-y-3 rounded-3xl bg-surface p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Plane size={18} aria-hidden /> Borte
      </h2>
      <p className="text-sm text-subtle">
        I perioden vises ingen vanning, gjødsling eller dusjing på I dag, og du får ikke det daglige varselet. Det som forfalt
        mens du var borte, vises som forfalt når du er hjemme igjen.
      </p>
      {active && (
        <p className="rounded-2xl bg-muted px-3 py-2 text-sm">
          {awayFrom! > today
            ? `Borte fra ${relativeDay(awayFrom!, today)} til ${relativeDay(awayUntil!, today)}`
            : `Du er borte til ${relativeDay(awayUntil!, today)}`}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">
          Fra
          <input type="date" value={f} onChange={(e) => setFrom(e.target.value)} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Til og med
          <input type="date" value={u} min={f} onChange={(e) => setUntil(e.target.value)} className={field} />
        </label>
      </div>
      <div className={`flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
        {(awayFrom || awayUntil) && (
          <button
            onClick={() => {
              update.mutate({ awayFrom: null, awayUntil: null });
              setFrom(null);
              setUntil(null);
            }}
            className="min-h-11 flex-1 rounded-full bg-muted text-sm font-medium"
          >
            {active ? 'Avslutt nå' : 'Fjern'}
          </button>
        )}
        <button
          disabled={!valid || update.isPending}
          onClick={() => update.mutate({ awayFrom: f, awayUntil: u })}
          className="min-h-11 flex-[2] rounded-full bg-primary text-sm font-semibold text-on-primary disabled:opacity-50"
        >
          {active ? 'Oppdater' : 'Sett som borte'}
        </button>
      </div>
      {update.isError && <p className="text-sm text-alert">Kunne ikke lagre. Prøv igjen.</p>}
    </div>
  );
}
