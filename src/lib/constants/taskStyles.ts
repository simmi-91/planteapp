import { TaskType } from '@/lib/types';

export const TASK_BADGE_STYLES: Record<TaskType, string> = {
  vanning: 'bg-blue-100 text-blue-700',
  gjødsling: 'bg-yellow-100 text-yellow-700',
  ompotting: 'bg-orange-100 text-orange-700',
  hypping: 'bg-violet-100 text-violet-700',
  sprøyting: 'bg-cyan-100 text-cyan-700',
  beskjæring: 'bg-rose-100 text-rose-700',
  'vekk-opp': 'bg-indigo-100 text-indigo-700',
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  vanning: 'Vanning',
  gjødsling: 'Gjødsling',
  ompotting: 'Ompotting',
  hypping: 'Hypping',
  sprøyting: 'Bladdusj',
  beskjæring: 'Beskjæring',
  'vekk-opp': 'Vekk fra dvale',
};

export type SectionColor = 'blue' | 'amber' | 'neutral';

// Header background + shared icon/text color + wrapping border per section,
// so each task section reads as one clearly bordered, color-coded group.
export const SECTION_COLOR_STYLES: Record<SectionColor, { header: string; text: string; border: string }> = {
  blue: { header: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  amber: { header: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  neutral: { header: 'bg-[#F0F4EC]', text: 'text-[#5A7A40]', border: 'border-[#D4E0CC]' },
};
