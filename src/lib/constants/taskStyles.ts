import { TaskType } from '@/lib/types';

export const TASK_BADGE_STYLES: Record<TaskType, string> = {
  vanning: 'bg-blue-100 text-blue-700',
  gjødsling: 'bg-yellow-100 text-yellow-700',
  ompotting: 'bg-orange-100 text-orange-700',
  hypping: 'bg-violet-100 text-violet-700',
  sprøyting: 'bg-cyan-100 text-cyan-700',
  beskjæring: 'bg-rose-100 text-rose-700',
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  vanning: 'Vanning',
  gjødsling: 'Gjødsling',
  ompotting: 'Ompotting',
  hypping: 'Hypping',
  sprøyting: 'Sprøyting',
  beskjæring: 'Beskjæring',
};
