'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useTasksStore } from '@/lib/store/tasksStore';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { CareTask, TaskType } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { History, Beaker, Leaf } from 'lucide-react';

const TASK_TYPE_LABELS: Record<TaskType, string> = {
  vanning: 'Vanning',
  gjødsling: 'Gjødsling',
  ompotting: 'Ompotting',
  hypping: 'Hypping',
  sprøyting: 'Sprøyting',
  beskjæring: 'Beskjæring',
};

type FilterType = 'alle' | 'vanning' | 'gjødsling' | 'annet';

const FILTERS: { value: FilterType; label: string }[] = [
  { value: 'alle', label: 'Alle' },
  { value: 'vanning', label: 'Vanning' },
  { value: 'gjødsling', label: 'Gjødsling' },
  { value: 'annet', label: 'Annet' },
];

function formatLogDate(isoString: string): string {
  const date = new Date(isoString);
  const MONTHS = [
    'jan', 'feb', 'mar', 'apr', 'mai', 'jun',
    'jul', 'aug', 'sep', 'okt', 'nov', 'des',
  ];
  const day = date.getDate();
  const month = MONTHS[date.getMonth()];
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}. ${month}, ${hours}:${minutes}`;
}

function matchesFilter(task: CareTask, filter: FilterType): boolean {
  if (filter === 'alle') return true;
  if (filter === 'vanning') return task.type === 'vanning';
  if (filter === 'gjødsling') return task.type === 'gjødsling';
  if (filter === 'annet') return task.type !== 'vanning' && task.type !== 'gjødsling';
  return true;
}

export default function LoggPage() {
  const { tasks } = useTasksStore();
  const { plants } = usePlantsStore();
  const { fertilizers, locations } = useSettingsStore();

  const [filter, setFilter] = useState<FilterType>('alle');

  const completedTasks = tasks
    .filter((t) => t.completedAt !== undefined)
    .sort((a, b) => {
      const aTime = a.completedAt ? new Date(a.completedAt).getTime() : 0;
      const bTime = b.completedAt ? new Date(b.completedAt).getTime() : 0;
      return bTime - aTime;
    });

  const filtered = completedTasks.filter((t) => matchesFilter(t, filter));

  function getPlant(plantId: string) {
    return plants.find((p) => p.id === plantId);
  }

  function getFertilizerName(id: string) {
    return fertilizers.find((f) => f.id === id)?.name ?? id;
  }

  function getLocationZoneLabel(locationId: string, zoneId: string): string {
    const loc = locations.find((l) => l.id === locationId);
    if (!loc) return '';
    const zone = loc.zones.find((z) => z.id === zoneId);
    if (!zone) return loc.name;
    return `${loc.name}, ${zone.name}`;
  }

  return (
    <>
      <PageHeader title="Logg" />

      {/* Filter bar */}
      <div className="sticky top-14 z-30 bg-plant-bg border-b border-plant-border">
        <div className="flex gap-2 px-4 py-2 overflow-x-auto">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              aria-pressed={filter === f.value}
              className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                filter === f.value
                  ? 'bg-plant-primary text-white'
                  : 'bg-white text-plant-primary border border-plant-border hover:border-plant-accent'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-3 max-w-lg mx-auto pb-24">
        {filtered.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-16 text-plant-muted">
            <History size={40} className="opacity-40" />
            <p className="text-sm">Ingen loggede oppgaver ennå</p>
          </div>
        )}

        {filtered.map((task) => {
          const plant = getPlant(task.plantId);
          return (
            <div
              key={task.id}
              className="bg-white rounded-xl border border-plant-border shadow-sm px-4 py-3"
            >
              <div className="flex items-start gap-3">
                {/* Plant photo or placeholder */}
                <div className="shrink-0 w-10 h-10 rounded-full overflow-hidden border border-plant-border bg-plant-bg flex items-center justify-center">
                  {plant?.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={plant.photo}
                      alt={plant.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Leaf size={18} className="text-plant-muted" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-plant-primary truncate text-sm">
                        {plant ? (plant.commonName ?? plant.name) : 'Ukjent plante'}
                      </p>
                      {plant && (
                        <p className="text-xs text-plant-muted truncate">
                          {getLocationZoneLabel(plant.locationId, plant.zoneId)}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge variant="secondary" className="text-[10px]">
                        {TASK_TYPE_LABELS[task.type]}
                      </Badge>
                      {task.completedAt && (
                        <span className="text-[11px] text-plant-muted whitespace-nowrap">
                          {formatLogDate(task.completedAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Fertilizer used */}
                  {task.fertilizerUsed && (
                    <div className="flex items-center gap-1 mt-1.5">
                      <Beaker size={12} className="text-plant-muted shrink-0" />
                      <span className="text-xs text-plant-muted">
                        {getFertilizerName(task.fertilizerUsed)}
                      </span>
                    </div>
                  )}

                  {/* Note */}
                  {task.note && (
                    <p className="text-xs text-plant-muted italic mt-1">{task.note}</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
