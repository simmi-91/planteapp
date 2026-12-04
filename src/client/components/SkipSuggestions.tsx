import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { SkipSuggestion } from '../lib/tasks';
import { taskTypes } from '../lib/taskTypes';

const SHOW_NAMES = 4;
const post = (body: { scheduleIds: string[]; action: 'disable' | 'enable' | 'keep' }) =>
  api<unknown>('/tasks/skip-plans', { method: 'POST', body: JSON.stringify(body) });

const names = (xs: string[]) => {
  if (xs.length > SHOW_NAMES) return `${xs.slice(0, SHOW_NAMES - 1).join(', ')} og ${xs.length - SHOW_NAMES + 1} til`;
  return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} og ${xs.at(-1)}`;
};

/** Forslag om å slå av planer som alltid hoppes over (gjødsling, dusjing …). «Behold» spør ikke før det er hoppet over på nytt. */
export function SkipSuggestions({
  suggestions,
  showToast,
}: {
  suggestions?: SkipSuggestion[];
  showToast: (message: string, onUndo?: () => Promise<void>) => void;
}) {
  const qc = useQueryClient();
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['tasks'] }), qc.invalidateQueries({ queryKey: ['plants'] })]);
  const mutation = useMutation({
    mutationFn: ({ s, action }: { s: SkipSuggestion; action: 'disable' | 'keep' }) => post({ scheduleIds: s.plants.map((p) => p.scheduleId), action }),
    onSuccess: (_r, { s, action }) => {
      void refresh();
      const label = taskTypes[s.taskType].label;
      const count = `${s.plants.length} ${s.plants.length === 1 ? 'plante' : 'planter'}`;
      if (action === 'keep') return showToast(`${label} beholdes for ${count}`);
      showToast(`${label} slått av for ${count}`, async () => {
        await post({ scheduleIds: s.plants.map((p) => p.scheduleId), action: 'enable' });
        await refresh();
      });
    },
    onError: () => showToast('Kunne ikke lagre. Prøv igjen.'),
  });

  if (!suggestions?.length) return null;
  return (
    <section aria-label="Oppgaver du hopper over" className="space-y-4 rounded-3xl bg-surface p-4">
      {suggestions.map((s) => {
        const { label, icon: Icon } = taskTypes[s.taskType];
        return (
          <div key={s.taskType}>
            <h2 className="flex items-center gap-2 font-semibold">
              <Icon size={18} aria-hidden /> Slå av {label.toLowerCase()}?
            </h2>
            <p className="mt-1 text-sm">
              Du har hoppet over {label.toLowerCase()} de siste tre gangene for {names(s.plants.map((p) => p.plantName))}. Du kan slå det på igjen under
              Rediger på plantesiden.
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ s, action: 'keep' })}
                className="min-h-10 rounded-full bg-muted px-4 text-sm font-medium disabled:opacity-50"
              >
                Behold
              </button>
              <button
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ s, action: 'disable' })}
                className="min-h-10 rounded-full bg-primary px-4 text-sm font-medium text-on-primary disabled:opacity-50"
              >
                Slå av {s.plants.length > 1 ? `for ${s.plants.length}` : ''}
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
