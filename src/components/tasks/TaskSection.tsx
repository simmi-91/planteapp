'use client';

import { CareTask, Plant, Fertilizer } from '@/lib/types';
import { TaskCard } from './TaskCard';

type TaskWithPlant = CareTask & {
  plant: Plant;
  locationName: string;
  zoneName: string;
  potName?: string;
};

interface TaskSectionProps {
  title: string;
  tasks: TaskWithPlant[];
  fertilizers: Fertilizer[];
  snoozeDefaultDays: number;
  hideBadge?: boolean;
  onComplete: (taskId: string, note?: string, fertilizerUsed?: string) => void;
  onSnooze: (taskId: string, days: number, note?: string) => void;
  onUncomplete: (taskId: string) => void;
}

export function TaskSection({
  title,
  tasks,
  fertilizers,
  snoozeDefaultDays,
  hideBadge = false,
  onComplete,
  onSnooze,
  onUncomplete,
}: TaskSectionProps) {
  if (tasks.length === 0) return null;

  return (
    <div className="mb-4">
      <h2 className="text-sm font-bold text-[#2D5016] mb-2 px-1">{title}</h2>
      <div className="flex flex-col gap-2">
        {tasks.map((t) => (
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
            onComplete={onComplete}
            onSnooze={onSnooze}
            onUncomplete={onUncomplete}
          />
        ))}
      </div>
    </div>
  );
}
