import { useState } from 'react';
import { BottomSheet } from '../components';
import { useSettings, useHandedness } from '../lib/hooks';
import { taskTypes } from '../lib/taskTypes';
import { useFertilizers, type DoneItem, type DueTask, type Outcome } from '../lib/tasks';

export const taskLabel = (t: DueTask) => (t.taskType === 'egen' && t.customLabel) || taskTypes[t.taskType].label;

/**
 * Langt-trykk-arket: dato, notat og (for gjødsling) gjødsel.
 * `group`: flere gjødslinger fullføres samlet (planter i samme potte).
 * `waterTasks`: vanninger som kan fullføres samtidig («Vannet også»).
 */
export function DoneSheet({
  task,
  group,
  waterTasks = [],
  today,
  onClose,
  onSubmit,
}: {
  task: DueTask;
  group?: DueTask[];
  waterTasks?: DueTask[];
  today: string;
  onClose: () => void;
  onSubmit: (items: DoneItem[], tasksDone: DueTask[], outcome: Outcome, wateredToo: boolean) => void;
}) {
  const left = useHandedness() === 'left';
  const isFertilizing = task.taskType === 'gjødsling';
  const fertilizers = useFertilizers(isFertilizing);
  const defaultFertilizerId = useSettings().data?.defaultFertilizerId ?? null;
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  // '' = standardgjødsel (serveren velger), 'none' = ingen
  const [fertilizer, setFertilizer] = useState('');
  // null = følger gjødselen: på for flytende gjødsel
  const [water, setWater] = useState<boolean | null>(null);
  const tasks = group ?? [task];
  const label = group ? `Gjødsling av ${group.length} planter` : taskLabel(task);

  const chosenId = fertilizer === 'none' ? null : fertilizer || defaultFertilizerId;
  const liquid = fertilizers.data?.find((f) => f.id === chosenId)?.type === 'flytende';
  const wateredToo = waterTasks.length > 0 && (water ?? liquid);

  function submit(outcome: Outcome) {
    const items: DoneItem[] = tasks.map((t) => {
      const item: DoneItem = { scheduleId: t.scheduleId, occurredOn: date || today };
      if (note.trim()) item.note = note.trim();
      if (isFertilizing && outcome === 'utført' && fertilizer) item.fertilizerId = fertilizer === 'none' ? null : fertilizer;
      return item;
    });
    const water = outcome === 'utført' && wateredToo;
    if (water) {
      for (const w of waterTasks) items.push({ scheduleId: w.scheduleId, occurredOn: date || today });
    }
    onSubmit(items, water ? [...tasks, ...waterTasks] : tasks, outcome, water);
  }

  const field = 'mt-1 block w-full rounded-2xl bg-bg px-3 py-2.5 text-base';

  return (
    <BottomSheet title={`${label}: ${task.plantName}`} onClose={onClose}>
      <h2 className="text-lg font-semibold">{group ? (task.potName ?? 'Potte') : task.plantName}</h2>
      <p className="mb-4 text-sm text-subtle">{label}</p>
      <div className="space-y-3">
        <label className="block text-sm font-medium">
          Dato
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={field} />
        </label>
        {isFertilizing && (
          <label className="block text-sm font-medium">
            Gjødsel
            <select value={fertilizer} onChange={(e) => setFertilizer(e.target.value)} className={field}>
              <option value="">Standardgjødsel</option>
              {fertilizers.data?.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
              <option value="none">Ingen</option>
            </select>
          </label>
        )}
        {isFertilizing && waterTasks.length > 0 && (
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={wateredToo}
              onChange={(e) => setWater(e.target.checked)}
              className="size-5 shrink-0 accent-[var(--color-primary)]"
            />
            <span>
              Vannet også
              <span className="block text-xs font-normal text-subtle">
                {waterTasks.length === 1 ? 'Fullfører vanningen samtidig' : `Fullfører ${waterTasks.length} vanninger samtidig`}
              </span>
            </span>
          </label>
        )}
        <label className="block text-sm font-medium">
          Notat
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={`${field} resize-none`} />
        </label>
      </div>
      <div className={`mt-5 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
        <button onClick={() => submit('hoppet-over')} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
          Hopp over
        </button>
        <button onClick={() => submit('utført')} className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary">
          Fullfør
        </button>
      </div>
    </BottomSheet>
  );
}
