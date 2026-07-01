'use client';

import { useState, useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react';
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
  icon?: LucideIcon;
  iconClassName?: string;
  tasks: TaskWithPlant[];
  fertilizers: Fertilizer[];
  snoozeDefaultDays: number;
  hideBadge?: boolean;
  subtitle?: string;
  children?: React.ReactNode;
  onComplete: (taskId: string, note?: string, fertilizerUsed?: string) => Promise<void>;
  onSnooze: (taskId: string, days: number, note?: string) => void;
  onUncomplete: (taskId: string) => Promise<void>;
}

export function TaskSection({
  title,
  icon: Icon,
  iconClassName = 'text-[#8FA882]',
  tasks,
  fertilizers,
  snoozeDefaultDays,
  hideBadge = false,
  subtitle,
  children,
  onComplete,
  onSnooze,
  onUncomplete,
}: TaskSectionProps) {
  const [open, setOpen] = useState(false);
  const autoOpened = useRef(false);

  useEffect(() => {
    if (!autoOpened.current && tasks.some((t) => !t.completedAt)) {
      setOpen(true);
      autoOpened.current = true;
    }
  }, [tasks]);

  if (tasks.length === 0) return null;

  return (
    <div className="mb-4">
      <button
        className="flex items-center gap-2 w-full text-left mb-1 px-1"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {Icon && <Icon size={14} className={`shrink-0 ${iconClassName}`} />}
        <h2 className="text-sm font-bold text-[#2D5016] flex-1">
          {title} <span className="font-normal text-[#8FA882]">({tasks.filter((t) => !!t.completedAt).length} av {tasks.length})</span>
        </h2>
        {open ? (
          <ChevronUp size={14} className="text-[#8FA882]" />
        ) : (
          <ChevronDown size={14} className="text-[#8FA882]" />
        )}
      </button>
      {subtitle && (
        <p className="text-xs text-[#8FA882] italic px-1 mb-2 leading-relaxed">{subtitle}</p>
      )}
      {open && (
        <div className="flex flex-col gap-2">
          {children ?? tasks.map((t) => (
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
      )}
    </div>
  );
}
