'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Leaf, BellMinus, Check, Loader2, SoapDispenserDroplet } from 'lucide-react';
import { CareTask, Plant, Fertilizer, TaskType } from '@/lib/types';
import { CheckInDialog } from './CheckInDialog';
import { SnoozeDialog } from './SnoozeDialog';
import { useLongPress } from '@/lib/hooks/useLongPress';
import { TASK_BADGE_STYLES, TASK_TYPE_LABELS as TASK_LABELS } from '@/lib/constants/taskStyles';
import { findRecommendedFertilizer } from '@/lib/utils/fertilizer';
import { useTasksStore } from '@/lib/store/tasksStore';
import { ExitPhase } from '@/lib/hooks/useExitingList';

interface TaskCardProps {
  task: CareTask;
  plant: Plant;
  locationName: string;
  zoneName: string;
  potName?: string;
  fertilizers: Fertilizer[];
  snoozeDefaultDays: number;
  hideBadge?: boolean;
  exitPhase?: ExitPhase;
  /** Hide the "Sted · Sone" line — use when a group header above already shows it. */
  hideLocation?: boolean;
  /** Fertilizer currently declared as "in the watering can" — see WateringCanSelector. */
  canFertilizerId?: string;
  onComplete: (taskId: string, note?: string, fertilizerUsed?: string, date?: string, alsoWater?: boolean) => Promise<void>;
  onSnooze: (taskId: string, days: number, note?: string) => void;
  onUncomplete: (taskId: string) => Promise<void>;
}

export function TaskCard({
  task,
  plant,
  locationName,
  zoneName,
  potName,
  fertilizers,
  snoozeDefaultDays,
  hideBadge = false,
  exitPhase,
  hideLocation = false,
  canFertilizerId,
  onComplete,
  onSnooze,
  onUncomplete,
}: TaskCardProps) {
  const router = useRouter();
  const deleteTask = useTasksStore((s) => s.deleteTask);
  const completed = !!task.completedAt;
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [uncompleting, setUncompleting] = useState(false);
  // Kept true for a moment after completion so the checkmark renders at
  // least once, even though the task may vanish from its list (and become
  // an exit-animation ghost carrying a pre-completion snapshot) in the very
  // same update — otherwise the ring briefly looks unchecked, like it failed.
  const [justCompleted, setJustCompleted] = useState(false);
  const justCompletedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (justCompletedTimer.current) clearTimeout(justCompletedTimer.current);
  }, []);
  const showCompleted = completed || justCompleted;

  const hasFertInfo = task.type === 'gjødsling' && !!plant.geminiPlan?.fertilizingRecommendedType;
  const hasWaterInfo = task.type === 'vanning' && !!plant.geminiPlan?.wateringNotes;
  const hasExpandableInfo = hasFertInfo || hasWaterInfo;

  const todayISO = new Date().toISOString().slice(0, 10);
  const daysOverdue = !task.completedAt && task.dueDate < todayISO
    ? Math.round((new Date(todayISO).getTime() - new Date(task.dueDate).getTime()) / 86_400_000)
    : 0;

  const useCan = task.type === 'gjødsling' && !!canFertilizerId;

  async function handleShortPress() {
    if (completing) return;
    setCompleting(true);
    try {
      const fertilizerId =
        task.type === 'gjødsling'
          ? canFertilizerId ?? findRecommendedFertilizer(fertilizers, plant.geminiPlan?.fertilizingRecommendedType)?.id
          : undefined;
      // Fertilizing straight from the can also counts as watering that plant.
      await onComplete(task.id, undefined, fertilizerId, undefined, useCan);
      setJustCompleted(true);
      justCompletedTimer.current = setTimeout(() => setJustCompleted(false), 1200);
    } finally {
      setCompleting(false);
    }
  }

  const checkInPress = useLongPress({
    onShortPress: handleShortPress,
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
      <div className={`flex items-center gap-3 bg-white rounded-xl border px-3 shadow-sm transition-opacity ${showCompleted ? 'py-1.5 opacity-50' : 'py-3'} border-[#D4E0CC]`}>
        {/* Plant photo — click to navigate to plant page */}
        <button
          onClick={() => router.push(`/planter/${plant.id}`)}
          className={`relative flex-shrink-0 cursor-pointer hover:opacity-70 transition-all ${showCompleted ? 'w-7 h-7' : 'w-12 h-12'}`}
          aria-label={`Gå til ${plant.commonName ?? plant.name}`}
          title={`Gå til ${plant.commonName ?? plant.name}`}
        >
          <div className="w-full h-full rounded-full overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
            {plant.photo ? (
              <img
                src={plant.photo}
                alt={plant.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <Leaf size={22} className="text-[#7BAE4F]" />
            )}
          </div>
          {daysOverdue > 0 && (
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/4 bg-red-500 text-white text-[9px] font-bold px-1.5 py-px rounded-full whitespace-nowrap leading-tight">
              {daysOverdue}d sent
            </span>
          )}
        </button>

        {/* Middle section — tappable to expand fertilizer info */}
        <div
          className={`flex-1 min-w-0 ${hasExpandableInfo ? 'cursor-pointer' : ''}`}
          onClick={hasExpandableInfo ? () => setExpanded((v) => !v) : undefined}
          role={hasExpandableInfo ? 'button' : undefined}
          tabIndex={hasExpandableInfo ? 0 : undefined}
          aria-expanded={hasExpandableInfo ? expanded : undefined}
          onKeyDown={hasExpandableInfo ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded((v) => !v); } } : undefined}
        >
          <p className={`font-semibold text-sm truncate ${showCompleted ? 'line-through text-[#8FA882]' : 'text-[#2D5016]'}`}>
            {plant.commonName ?? plant.name}
          </p>
          {!showCompleted && (
            <>
              {hideLocation ? (
                potName && <p className="text-xs text-[#8FA882] truncate">{potName}</p>
              ) : (
                <p className="text-xs text-[#8FA882] truncate">
                  {locationName} · {zoneName}{potName ? ` · ${potName}` : ''}
                </p>
              )}
              {!hideBadge && (
                <span
                  className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-medium ${TASK_BADGE_STYLES[task.type]}`}
                >
                  {TASK_LABELS[task.type]}
                </span>
              )}
              {hasFertInfo && (
                <p className={`text-xs text-[#8FA882] mt-0.5 ${expanded ? '' : 'truncate'}`}>
                  {plant.geminiPlan!.fertilizingRecommendedType}
                  {plant.geminiPlan!.fertilizingDosageNote ? ` · ${plant.geminiPlan!.fertilizingDosageNote}` : ''}
                </p>
              )}
              {hasWaterInfo && (
                <p className={`text-xs text-[#8FA882] mt-0.5 ${expanded ? '' : 'truncate'}`}>
                  {plant.geminiPlan!.wateringNotes}
                </p>
              )}
            </>
          )}
        </div>

        {/* Right section: snooze + checkbox */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {!showCompleted && (
            <button
              onClick={() => setSnoozeOpen(true)}
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[#F0F4EC] transition-colors"
              aria-label={`Utsett ${TASK_LABELS[task.type].toLowerCase()} for ${plant.commonName ?? plant.name}`}
            >
              <BellMinus size={18} className="text-[#8FA882]" aria-hidden="true" />
            </button>
          )}

          {showCompleted ? (
            uncompleting ? (
              <div className="w-8 h-8 flex items-center justify-center">
                <Loader2 size={18} className="text-[#7BAE4F] animate-spin" />
              </div>
            ) : (
              <button
                onClick={async () => {
                  setUncompleting(true);
                  try { await onUncomplete(task.id); } finally { setUncompleting(false); }
                }}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-[#2D5016] hover:bg-[#2D5016]/70 transition-colors select-none"
                aria-label="Angre fullføring"
              >
                <Check size={16} className="text-white" />
              </button>
            )
          ) : completing ? (
            <div className="w-8 h-8 flex items-center justify-center">
              <Loader2 size={18} className="text-[#7BAE4F] animate-spin" />
            </div>
          ) : (
            <button
              {...checkInPress}
              className="relative w-8 h-8 flex items-center justify-center rounded-full border-2 border-[#D4E0CC] hover:border-[#2D5016] hover:bg-[#F0F4EC] active:bg-[#D4E0CC] active:scale-90 transition-all select-none"
              aria-label={
                useCan
                  ? `Gjødsle og vann fra kannen for ${plant.commonName ?? plant.name} (hold for notat)`
                  : `Merk ${TASK_LABELS[task.type].toLowerCase()} som fullført for ${plant.commonName ?? plant.name} (hold for notat)`
              }
            >
              {useCan && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-500 ring-2 ring-white flex items-center justify-center">
                  <SoapDispenserDroplet size={9} className="text-white" aria-hidden="true" />
                </span>
              )}
            </button>
          )}
        </div>
      </div>
        </div>
      </div>

      <CheckInDialog
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        taskType={task.type}
        fertilizers={task.type === 'gjødsling' ? fertilizers : undefined}
        recommendedFertilizerType={task.type === 'gjødsling' ? plant.geminiPlan?.fertilizingRecommendedType : undefined}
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
