'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Leaf, Loader2, Check } from 'lucide-react';
import { CareTask, Plant, TaskType, Fertilizer } from '@/lib/types';
import { ExitPhase } from '@/lib/hooks/useExitingList';
import { findRecommendedFertilizer } from '@/lib/utils/fertilizer';

const SUGGESTION_TEXT: Record<TaskType, string> = {
  vanning: 'Kan trenge vanning',
  gjødsling: 'Kan trenge gjødsling',
  ompotting: 'Kan trenge ompotting',
  hypping: 'Kan trenge hypping',
  sprøyting: 'Kan trenge bladdusj',
  beskjæring: 'Kan trenge beskjæring',
  'vekk-opp': 'Klar til å vekkes fra dvale',
};

interface SuggestionTaskRowProps {
  task: CareTask;
  plant: Plant;
  potName?: string;
  exitPhase?: ExitPhase;
  fertilizers?: Fertilizer[];
  onComplete: (taskId: string, note?: string, fertilizerUsed?: string) => Promise<void>;
  onUncomplete: (taskId: string) => Promise<void>;
}

/**
 * A calmer alternative to TaskCard for "Annet" — these are loose suggestions
 * ("might need pruning") rather than must-do-today chores, so no overdue
 * badge, no snooze, just a link to the plant and a way to mark it done.
 */
export function SuggestionTaskRow({
  task,
  plant,
  potName,
  exitPhase,
  fertilizers,
  onComplete,
  onUncomplete,
}: SuggestionTaskRowProps) {
  const completed = !!task.completedAt;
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
  const showCompleted = completed || justCompleted;
  const collapsing = exitPhase === 'collapsing';

  return (
    <div
      className="grid transition-[grid-template-rows,opacity] duration-[380ms] ease-in-out"
      style={{ gridTemplateRows: collapsing ? '0fr' : '1fr', opacity: collapsing ? 0 : 1 }}
    >
      <div className={`overflow-hidden min-h-0 ${exitPhase ? 'pointer-events-none' : ''}`}>
        <div className="flex items-center gap-2.5 py-1.5">
          <Link
            href={`/planter/${plant.id}`}
            className={`flex items-center gap-2.5 flex-1 min-w-0 ${showCompleted ? 'opacity-50' : 'hover:opacity-80'} transition-opacity`}
          >
            <div className="flex-shrink-0 w-8 h-8 rounded-full overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
              {plant.photo ? (
                <img src={plant.photo} alt={plant.name} className="w-full h-full object-cover" />
              ) : (
                <Leaf size={14} className="text-[#7BAE4F]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-sm truncate ${showCompleted ? 'line-through text-[#8FA882]' : 'font-medium text-[#2D5016]'}`}>
                {plant.commonName ?? plant.name}
              </p>
              <p className="text-xs text-[#8FA882] truncate">
                {SUGGESTION_TEXT[task.type]}{potName ? ` · ${potName}` : ''}
              </p>
            </div>
          </Link>

          {showCompleted ? (
            uncompleting ? (
              <div className="w-7 h-7 flex items-center justify-center shrink-0">
                <Loader2 size={14} className="text-[#7BAE4F] animate-spin" />
              </div>
            ) : (
              <button
                onClick={async () => {
                  setUncompleting(true);
                  try { await onUncomplete(task.id); } finally { setUncompleting(false); }
                }}
                className="w-7 h-7 flex items-center justify-center rounded-full bg-[#2D5016] hover:bg-[#2D5016]/70 transition-colors shrink-0"
                aria-label="Angre fullføring"
              >
                <Check size={12} className="text-white" />
              </button>
            )
          ) : completing ? (
            <div className="w-7 h-7 flex items-center justify-center shrink-0">
              <Loader2 size={14} className="text-[#7BAE4F] animate-spin" />
            </div>
          ) : (
            <button
              onClick={async () => {
                setCompleting(true);
                try {
                  const recommendedFertId =
                    task.type === 'gjødsling'
                      ? findRecommendedFertilizer(fertilizers, plant.geminiPlan?.fertilizingRecommendedType)?.id
                      : undefined;
                  await onComplete(task.id, undefined, recommendedFertId);
                  setJustCompleted(true);
                  justCompletedTimer.current = setTimeout(() => setJustCompleted(false), 1200);
                } finally { setCompleting(false); }
              }}
              className="w-7 h-7 flex items-center justify-center rounded-full border-2 border-[#D4E0CC] hover:border-[#2D5016] hover:bg-[#F0F4EC] active:scale-90 transition-all shrink-0"
              aria-label={`Merk ${SUGGESTION_TEXT[task.type].toLowerCase()} som gjort for ${plant.commonName ?? plant.name}`}
            />
          )}
        </div>
      </div>
    </div>
  );
}
