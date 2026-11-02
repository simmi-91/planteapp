import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { cloudText, seasonField, typicalLux } from '../../shared/light';
import { deleteReading, lightReadingsKey, useLightReadings } from '../lib/lightReadings';

const when = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Oslo' });
const nb = new Intl.NumberFormat('nb-NO');
const LEVEL = { mørkt: 'Mørkt', skygge: 'Skygge', indirekte: 'Indirekte', sol: 'Sol' } as const;

/** Loggen over lysmålinger for en sone, med typisk verdi per sesong. `pending` = målinger som lagres når sonen lagres. */
export function LightLog({ zoneId, pending }: { zoneId?: string; pending: number }) {
  const qc = useQueryClient();
  const q = useLightReadings(zoneId);
  const readings = q.data ?? [];
  if (!readings.length && !pending) return null;

  const summer = typicalLux(readings, 'luxSummer');
  const winter = typicalLux(readings, 'luxWinter');
  const thisSeason = seasonField(new Date().getMonth() + 1);

  return (
    <details className="rounded-2xl bg-bg px-3 py-2 text-sm">
      <summary className="min-h-9 cursor-pointer py-1.5 font-medium">
        Lysmålinger ({readings.length + pending})
      </summary>
      <div className="space-y-2 pb-1">
        <p className="text-subtle">
          Typisk sommer: {summer ? `${nb.format(summer.lux)} lux (${summer.count})` : 'ingen målinger'}
          {' · '}vinter: {winter ? `${nb.format(winter.lux)} lux (${winter.count})` : 'ingen målinger'}
          {(thisSeason === 'luxSummer' ? summer : winter) ? '' : ' · mål gjerne i denne sesongen'}
        </p>
        {pending > 0 && <p className="text-subtle">{pending} ny{pending === 1 ? '' : 'e'} måling{pending === 1 ? '' : 'er'} lagres når sonen lagres.</p>}
        <ul className="space-y-1">
          {readings.slice(0, 8).map((r) => (
            <li key={r.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{nb.format(r.lux)} lux</span> · {LEVEL[r.lightLevel]}
                <span className="block text-xs text-subtle">
                  {when.format(new Date(r.measuredAt))}
                  {cloudText(r.cloudCover) && ` · ${cloudText(r.cloudCover)}`}
                  {r.method === 'luma' && ' · grovt anslag'}
                </span>
              </span>
              <button
                type="button"
                aria-label="Slett måling"
                onClick={() => zoneId && deleteReading(zoneId, r.id).then(() => qc.invalidateQueries({ queryKey: lightReadingsKey(zoneId) }))}
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-subtle"
              >
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
