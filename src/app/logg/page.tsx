'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { useTasksStore } from '@/lib/store/tasksStore';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { CareTask, TaskType } from '@/lib/types';
import { History, Beaker, Leaf } from 'lucide-react';
import { TASK_BADGE_STYLES, TASK_TYPE_LABELS } from '@/lib/constants/taskStyles';

type FilterType = 'alle' | 'vanning' | 'gjødsling' | 'annet';

const FILTERS: { value: FilterType; label: string }[] = [
  { value: 'alle', label: 'Alle' },
  { value: 'vanning', label: 'Vanning' },
  { value: 'gjødsling', label: 'Gjødsling' },
  { value: 'annet', label: 'Annet' },
];

const MONTHS_LONG = [
  'januar', 'februar', 'mars', 'april', 'mai', 'juni',
  'jul', 'august', 'september', 'oktober', 'november', 'desember',
];

function formatDateHeader(isoDate: string): string {
  const date = new Date(isoDate + 'T12:00:00');
  return `${date.getDate()}. ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
}

function formatTime(isoString: string): string {
  const date = new Date(isoString);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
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
    .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!));

  const filtered = completedTasks.filter((t) => matchesFilter(t, filter));

  // Group by completion date
  const grouped = filtered.reduce<Record<string, CareTask[]>>((acc, task) => {
    const key = task.completedAt!.slice(0, 10);
    (acc[key] ??= []).push(task);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  function getPlant(plantId: string) {
    return plants.find((p) => p.id === plantId);
  }

  function getFertilizer(id: string) {
    return fertilizers.find((f) => f.id === id);
  }

  function getLocationZoneLabel(locationId: string, zoneId: string): string {
    const loc = locations.find((l) => l.id === locationId);
    if (!loc) return '';
    const zone = loc.zones.find((z) => z.id === zoneId);
    return zone ? `${loc.name} · ${zone.name}` : loc.name;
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

      <div className="px-4 pt-4 pb-24 max-w-lg mx-auto flex flex-col gap-5">
        {filtered.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-16 text-plant-muted">
            <History size={40} className="opacity-40" />
            <p className="text-sm">Ingen loggede oppgaver ennå</p>
          </div>
        )}

        {sortedDates.map((dateKey) => (
          <div key={dateKey}>
            <h2 className="text-sm font-bold text-[#2D5016] mb-2 px-1">
              {formatDateHeader(dateKey)}
            </h2>
            <div className="bg-white rounded-xl border border-plant-border overflow-hidden">
              {grouped[dateKey].map((task, i) => {
                const plant = getPlant(task.plantId);
                const fert = task.fertilizerUsed ? getFertilizer(task.fertilizerUsed) : null;
                const hasExtra = !!task.fertilizerUsed || !!task.note;
                const isLast = i === grouped[dateKey].length - 1;

                const row = (
                  <div className={`flex items-start gap-2.5 px-3 py-2 hover:bg-[#E8F0E0] transition-colors ${!isLast ? 'border-b border-plant-border' : ''}`}>
                    <div className="shrink-0 w-8 h-8 rounded-lg overflow-hidden bg-plant-bg flex items-center justify-center mt-0.5">
                      {plant?.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={plant.photo} alt={plant.name} className="w-full h-full object-cover" />
                      ) : (
                        <Leaf size={14} className="text-plant-muted" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 justify-between">
                        <div className="min-w-0">
                          <span className="text-sm font-medium text-[#2D5016] truncate block">
                            {plant ? (plant.commonName ?? plant.name) : 'Ukjent plante'}
                          </span>
                          {plant && (
                            <span className="text-[11px] text-plant-muted truncate block">
                              {getLocationZoneLabel(plant.locationId, plant.zoneId)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${TASK_BADGE_STYLES[task.type]}`}>
                            {TASK_TYPE_LABELS[task.type]}
                          </span>
                          {task.completedAt && (
                            <span className="text-[11px] text-plant-muted whitespace-nowrap">
                              {formatTime(task.completedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                      {hasExtra && (
                        <div className="flex items-center flex-wrap gap-1.5 mt-1">
                          {fert && (
                            <>
                              <Beaker size={11} className="text-plant-muted shrink-0" />
                              <span className="text-[11px] text-plant-muted">{fert.name}</span>
                              {fert.role && (
                                <span className="text-[10px] text-plant-muted bg-plant-bg border border-plant-border rounded-full px-1.5 py-px leading-none">
                                  {fert.role}
                                </span>
                              )}
                            </>
                          )}
                          {task.note && (
                            <span className="text-[11px] text-plant-muted italic">{fert ? '· ' : ''}{task.note}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );

                return plant ? (
                  <Link key={task.id} href={`/planter/${plant.id}`} className="block">
                    {row}
                  </Link>
                ) : (
                  <div key={task.id}>{row}</div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
