'use client';

import { MapPin } from 'lucide-react';
import { CareTask, Plant, Fertilizer } from '@/lib/types';
import { TaskCard } from './TaskCard';
import { ExitPhase } from '@/lib/hooks/useExitingList';

type TaskWithPlant = CareTask & {
  plant: Plant;
  locationName: string;
  zoneName: string;
  potName?: string;
  _exitPhase?: ExitPhase;
};

/** Renders one row for a task; `hideLocation` is always true here since a group header covers it. */
export type RenderTaskItem = (task: TaskWithPlant, ctx: { hideLocation: boolean }) => React.ReactNode;

interface GroupedTaskRowsProps {
  /** Already run through useExitingList by the caller. */
  tasks: TaskWithPlant[];
  fertilizers: Fertilizer[];
  snoozeDefaultDays: number;
  hideBadge?: boolean;
  /** Override the default TaskCard row with a custom renderer (e.g. a lighter-weight suggestion row). */
  renderItem?: RenderTaskItem;
  /** Fertilizer currently declared as "in the watering can" — see WateringCanSelector. */
  canFertilizerId?: string;
  onComplete: (taskId: string, note?: string, fertilizerUsed?: string, date?: string, alsoWater?: boolean) => Promise<void>;
  onSnooze: (taskId: string, days: number, note?: string) => void;
  onUncomplete: (taskId: string) => Promise<void>;
}

/**
 * Renders tasks grouped by Sted + Sone, with a small header whenever the
 * place changes — so it's clear when moving from room to room. Pass tasks
 * through useExitingList first so completed items dim → squeeze-collapse
 * instead of vanishing instantly.
 */
export function GroupedTaskRows({
  tasks,
  fertilizers,
  snoozeDefaultDays,
  hideBadge = false,
  renderItem,
  canFertilizerId,
  onComplete,
  onSnooze,
  onUncomplete,
}: GroupedTaskRowsProps) {
  const rows: React.ReactNode[] = [];
  let lastGroupKey: string | null = null;
  for (const t of tasks) {
    // Group continuity is checked for every item regardless of exit phase —
    // `tasks` is recomputed fresh each render, so an exiting item's header
    // must keep being re-emitted for as long as the item itself is still
    // rendered, or it disappears the instant the item starts exiting instead
    // of staying until the exit animation actually finishes.
    const groupKey = `${t.locationName}||${t.zoneName}`;
    if (groupKey !== lastGroupKey) {
      rows.push(
        <p
          key={`hdr-${groupKey}-${t.id}`}
          className="flex items-center gap-1 text-[11px] font-semibold text-[#8FA882] uppercase tracking-wide px-1 mt-2 first:mt-0"
        >
          <MapPin size={10} className="shrink-0" aria-hidden="true" />
          {t.locationName}{t.zoneName ? ` · ${t.zoneName}` : ''}
        </p>
      );
      lastGroupKey = groupKey;
    }
    rows.push(
      renderItem ? (
        <div key={t.id}>{renderItem(t, { hideLocation: true })}</div>
      ) : (
        <TaskCard
          key={t.id}
          task={t}
          plant={t.plant}
          locationName={t.locationName}
          zoneName={t.zoneName}
          potName={t.potName}
          fertilizers={fertilizers}
          snoozeDefaultDays={snoozeDefaultDays}
          hideBadge={hideBadge}
          hideLocation
          exitPhase={t._exitPhase}
          canFertilizerId={canFertilizerId}
          onComplete={onComplete}
          onSnooze={onSnooze}
          onUncomplete={onUncomplete}
        />
      )
    );
  }

  return <>{rows}</>;
}
