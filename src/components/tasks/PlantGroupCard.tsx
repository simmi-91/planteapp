'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Leaf, BellMinus, Check, Loader2 } from 'lucide-react';
import { CareTask, Plant, Fertilizer } from '@/lib/types';
import { CheckInDialog } from './CheckInDialog';
import { SnoozeDialog } from './SnoozeDialog';
import { useLongPress } from '@/lib/hooks/useLongPress';
import { TASK_BADGE_STYLES, TASK_TYPE_LABELS as TASK_LABELS } from '@/lib/constants/taskStyles';
import { findRecommendedFertilizer } from '@/lib/utils/fertilizer';
import { useTasksStore } from '@/lib/store/tasksStore';
import { ExitPhase, useExitingList } from '@/lib/hooks/useExitingList';

type TaskWithPlant = CareTask & {
  plant: Plant;
  locationName: string;
  zoneName: string;
  potName?: string;
};

interface PlantGroupCardProps {
  tasks: TaskWithPlant[];
  fertilizers: Fertilizer[];
  snoozeDefaultDays: number;
  onComplete: (taskId: string, note?: string, fertilizerUsed?: string, date?: string, alsoWater?: boolean) => Promise<void>;
  onSnooze: (taskId: string, days: number, note?: string) => void;
  onUncomplete: (taskId: string) => Promise<void>;
}

function TaskRow({
  task,
  fertilizers,
  snoozeDefaultDays,
  exitPhase,
  onComplete,
  onSnooze,
  onUncomplete,
}: {
  task: TaskWithPlant;
  fertilizers: Fertilizer[];
  snoozeDefaultDays: number;
  exitPhase?: ExitPhase;
  onComplete: PlantGroupCardProps['onComplete'];
  onSnooze: PlantGroupCardProps['onSnooze'];
  onUncomplete: PlantGroupCardProps['onUncomplete'];
}) {
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [uncompleting, setUncompleting] = useState(false);
  // Kept true for a moment after completion so the checkmark renders at
  // least once, even if the task leaves this list (and becomes an
  // exit-animation ghost carrying a pre-completion snapshot) in the same
  // update — otherwise the ring briefly looks unchecked, like it failed.
  const [justCompleted, setJustCompleted] = useState(false);
  const justCompletedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (justCompletedTimer.current) clearTimeout(justCompletedTimer.current);
  }, []);
  const deleteTask = useTasksStore((s) => s.deleteTask);
  const completed = !!task.completedAt;
  const showCompleted = completed || justCompleted;

  const todayISO = new Date().toISOString().slice(0, 10);
  const daysOverdue =
    !completed && task.dueDate < todayISO
      ? Math.round((new Date(todayISO).getTime() - new Date(task.dueDate).getTime()) / 86_400_000)
      : 0;

  const checkInPress = useLongPress({
    onShortPress: async () => {
      if (completing) return;
      setCompleting(true);
      try {
        const recommendedFertId =
          task.type === 'gjødsling'
            ? findRecommendedFertilizer(fertilizers, task.plant.geminiPlan?.fertilizingRecommendedType)?.id
            : undefined;
        await onComplete(task.id, undefined, recommendedFertId);
        setJustCompleted(true);
        justCompletedTimer.current = setTimeout(() => setJustCompleted(false), 1200);
      } finally { setCompleting(false); }
    },
    onLongPress: () => setCheckInOpen(true),
  });

  const collapsing = exitPhase === 'collapsing';

  return (
    <>
      <div
        className="grid transition-[grid-template-rows,opacity] duration-[380ms] ease-in-out"
        style={{ gridTemplateRows: collapsing ? '0fr' : '1fr', opacity: collapsing ? 0 : 1 }}
      >
        <div className={`overflow-hidden min-h-0 ${exitPhase ? 'pointer-events-none' : ''}`}>
      <div className={`flex items-center gap-2 px-3 py-2.5 border-t border-[#E8F0E0] ${showCompleted ? 'opacity-50' : ''}`}>
        <div className="flex-1 min-w-0">
          <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${TASK_BADGE_STYLES[task.type]}`}>
            {TASK_LABELS[task.type]}
          </span>
          {daysOverdue > 0 && (
            <span className="ml-1.5 text-[10px] text-red-500 font-medium">{daysOverdue}d sent</span>
          )}
        </div>

        {!showCompleted && (
          <button
            onClick={() => setSnoozeOpen(true)}
            className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-[#F0F4EC] transition-colors shrink-0"
            aria-label={`Utsett ${TASK_LABELS[task.type].toLowerCase()}`}
          >
            <BellMinus size={15} className="text-[#8FA882]" />
          </button>
        )}

        {showCompleted ? (
          uncompleting ? (
            <div className="w-7 h-7 flex items-center justify-center">
              <Loader2 size={15} className="text-[#7BAE4F] animate-spin" />
            </div>
          ) : (
            <button
              onClick={async () => {
                setUncompleting(true);
                try { await onUncomplete(task.id); } finally { setUncompleting(false); }
              }}
              className="w-7 h-7 flex items-center justify-center rounded-full bg-[#2D5016] hover:bg-[#2D5016]/70 shrink-0"
              aria-label="Angre fullføring"
            >
              <Check size={13} className="text-white" />
            </button>
          )
        ) : completing ? (
          <div className="w-7 h-7 flex items-center justify-center">
            <Loader2 size={15} className="text-[#7BAE4F] animate-spin" />
          </div>
        ) : (
          <button
            {...checkInPress}
            className="w-7 h-7 flex items-center justify-center rounded-full border-2 border-[#D4E0CC] hover:border-[#2D5016] hover:bg-[#F0F4EC] active:bg-[#D4E0CC] active:scale-90 transition-all select-none shrink-0"
            aria-label={`Merk ${TASK_LABELS[task.type].toLowerCase()} som fullført (hold for notat)`}
          />
        )}
      </div>
        </div>
      </div>

      <CheckInDialog
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        taskType={task.type}
        fertilizers={task.type === 'gjødsling' ? fertilizers : undefined}
        recommendedFertilizerType={task.type === 'gjødsling' ? task.plant.geminiPlan?.fertilizingRecommendedType : undefined}
        onConfirm={(note, fertilizerUsed, date, alsoWater) =>
          onComplete(task.id, note, fertilizerUsed, date, alsoWater)
        }
      />
      <SnoozeDialog
        open={snoozeOpen}
        onClose={() => setSnoozeOpen(false)}
        snoozeDefaultDays={snoozeDefaultDays}
        onConfirm={(days, note) => onSnooze(task.id, days, note)}
        onDelete={() => deleteTask(task.id)}
      />
    </>
  );
}

export function PlantGroupCard({
  tasks,
  fertilizers,
  snoozeDefaultDays,
  onComplete,
  onSnooze,
  onUncomplete,
}: PlantGroupCardProps) {
  const router = useRouter();
  const { plant, locationName, zoneName, potName } = tasks[0];
  const displayedTasks = useExitingList(tasks);

  return (
    <div className="bg-white rounded-xl border border-[#D4E0CC] shadow-sm overflow-hidden">
      <button
        onClick={() => router.push(`/planter/${plant.id}`)}
        className="flex items-center gap-3 px-3 py-2.5 w-full text-left hover:bg-[#F0F4EC] transition-colors"
      >
        <div className="flex-shrink-0 w-10 h-10 rounded-full overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
          {plant.photo ? (
            <img src={plant.photo} alt={plant.name} className="w-full h-full object-cover" />
          ) : (
            <Leaf size={18} className="text-[#7BAE4F]" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-[#2D5016] truncate">{plant.commonName ?? plant.name}</p>
          <p className="text-xs text-[#8FA882] truncate">
            {locationName} · {zoneName}{potName ? ` · ${potName}` : ''}
          </p>
        </div>
      </button>

      {displayedTasks.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          fertilizers={fertilizers}
          snoozeDefaultDays={snoozeDefaultDays}
          exitPhase={task._exitPhase}
          onComplete={onComplete}
          onSnooze={onSnooze}
          onUncomplete={onUncomplete}
        />
      ))}
    </div>
  );
}
