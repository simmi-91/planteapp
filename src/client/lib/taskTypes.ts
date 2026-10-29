import {
  ClipboardCheck,
  Droplets,
  FlaskConical,
  Layers,
  RotateCw,
  Scissors,
  ShowerHead,
  Shovel,
  Sparkles,
  SprayCan,
  Sunrise,
  type LucideIcon,
} from 'lucide-react';
import type { TaskType } from './tasks';

export const taskTypes: Record<TaskType, { label: string; icon: LucideIcon }> = {
  vanning: { label: 'Vanning', icon: Droplets },
  gjødsling: { label: 'Gjødsling', icon: FlaskConical },
  ompotting: { label: 'Ompotting', icon: Shovel },
  hypping: { label: 'Hypping', icon: Layers },
  dusjing: { label: 'Dusjing', icon: ShowerHead },
  sprøyting: { label: 'Sprøyting', icon: SprayCan },
  beskjæring: { label: 'Beskjæring', icon: Scissors },
  rotering: { label: 'Rotering', icon: RotateCw },
  rengjøring: { label: 'Rengjøring', icon: Sparkles },
  'vekk-opp': { label: 'Vekk opp', icon: Sunrise },
  egen: { label: 'Egen oppgave', icon: ClipboardCheck },
};

export const isTaskType = (t: string): t is TaskType => t in taskTypes;
