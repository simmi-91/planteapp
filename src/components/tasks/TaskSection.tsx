'use client';

import { useState, useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react';
import { CareTask, Plant, Fertilizer } from '@/lib/types';
import { GroupedTaskRows, type RenderTaskItem } from './GroupedTaskRows';
import { useExitingList } from '@/lib/hooks/useExitingList';
import { SECTION_COLOR_STYLES, type SectionColor } from '@/lib/constants/taskStyles';

type TaskWithPlant = CareTask & {
  plant: Plant;
  locationName: string;
  zoneName: string;
  potName?: string;
};

interface TaskSectionProps {
  title: string;
  icon?: LucideIcon;
  color?: SectionColor;
  tasks: TaskWithPlant[];
  fertilizers: Fertilizer[];
  snoozeDefaultDays: number;
  hideBadge?: boolean;
  subtitle?: string;
  children?: React.ReactNode;
  renderItem?: RenderTaskItem;
  onComplete: (taskId: string, note?: string, fertilizerUsed?: string) => Promise<void>;
  onSnooze: (taskId: string, days: number, note?: string) => void;
  onUncomplete: (taskId: string) => Promise<void>;
}

export function TaskSection({
  title,
  icon: Icon,
  color = 'neutral',
  tasks,
  fertilizers,
  snoozeDefaultDays,
  hideBadge = false,
  subtitle,
  children,
  renderItem,
  onComplete,
  onSnooze,
  onUncomplete,
}: TaskSectionProps) {
  const [open, setOpen] = useState(false);
  const autoOpened = useRef(false);
  const displayedTasks = useExitingList(tasks);
  const style = SECTION_COLOR_STYLES[color];

  useEffect(() => {
    if (!autoOpened.current && tasks.some((t) => !t.completedAt)) {
      setOpen(true);
      autoOpened.current = true;
    }
  }, [tasks]);

  if (displayedTasks.length === 0) return null;

  return (
    <div className={`mb-4 rounded-xl border overflow-hidden ${style.border}`}>
      <button
        className={`flex items-center gap-2 w-full text-left px-3 py-2.5 ${style.header}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {Icon && <Icon size={14} className={`shrink-0 ${style.text}`} />}
        <h2 className={`text-sm font-bold flex-1 ${style.text}`}>
          {title} <span className="font-normal opacity-70">({tasks.filter((t) => !!t.completedAt).length} av {tasks.length})</span>
        </h2>
        {open ? (
          <ChevronUp size={14} className={style.text} />
        ) : (
          <ChevronDown size={14} className={style.text} />
        )}
      </button>
      {subtitle && (
        <p className={`text-xs italic px-3 pt-2 leading-relaxed ${style.text} opacity-80`}>{subtitle}</p>
      )}
      {open && (
        <div className="flex flex-col gap-2 p-2 bg-white">
          {children ?? (
            <GroupedTaskRows
              tasks={displayedTasks}
              fertilizers={fertilizers}
              snoozeDefaultDays={snoozeDefaultDays}
              hideBadge={hideBadge}
              renderItem={renderItem}
              onComplete={onComplete}
              onSnooze={onSnooze}
              onUncomplete={onUncomplete}
            />
          )}
        </div>
      )}
    </div>
  );
}
