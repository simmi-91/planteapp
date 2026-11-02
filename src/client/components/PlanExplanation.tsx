import { RotateCcw } from 'lucide-react';
import { ActionRow } from '../components';
import { describePlan, usePlantPlan, useResetLearning } from '../lib/plan';
import { taskTypes } from '../lib/taskTypes';

/**
 * Hvorfor intervallet er som det er, per gjentakende oppgave, med «Nullstill læring» der læringen har endret det.
 * Bruk: <PlanExplanation plantId={plant.id} />
 */
export function PlanExplanation({ plantId }: { plantId: string }) {
  const plan = usePlantPlan(plantId);
  const reset = useResetLearning(plantId);
  const items = (plan.data?.plan ?? []).filter((p) => p.enabled);
  if (!items.length) return null;

  return (
    <ul className="space-y-3">
      {items.map(({ scheduleId, taskType, customLabel, explanation: e }) => {
        const { label, icon: Icon } = taskTypes[taskType];
        return (
          <li key={scheduleId}>
            <ActionRow
              actions={
                e.learnedFactor !== 1 && (
                  <button
                    onClick={() => reset.mutate(scheduleId)}
                    disabled={reset.isPending}
                    className="flex min-h-11 items-center gap-1 rounded-full bg-muted px-3 text-sm disabled:opacity-50"
                  >
                    <RotateCcw size={14} aria-hidden /> Nullstill læring
                  </button>
                )
              }
            >
              <p className="flex items-center gap-1 text-sm font-medium">
                <Icon size={14} aria-hidden /> {(taskType === 'egen' && customLabel) || label}
              </p>
              <p className="text-sm text-subtle">{describePlan(e)}</p>
            </ActionRow>
          </li>
        );
      })}
    </ul>
  );
}
