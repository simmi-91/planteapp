'use client';

import { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Leaf, Pencil, Trash2, ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { GeminiPlanDisplay } from '@/components/plants/GeminiPlanDisplay';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { stageLabel, nextStage } from '@/lib/utils/stages';
import { toISODate, formatLifecycleDate } from '@/lib/utils/dates';
import { TaskType, LIFECYCLE_EVENT_LABELS } from '@/lib/types';

const TASK_LABELS: Record<TaskType, string> = {
  vanning: 'Vanning',
  gjødsling: 'Gjødsling',
  ompotting: 'Ompotting',
  herding: 'Herding',
  stadiesjekk: 'Stadiesjekk',
  hypping: 'Hypping',
};

const TASK_BADGE_STYLES: Record<TaskType, string> = {
  vanning: 'bg-blue-100 text-blue-700',
  gjødsling: 'bg-yellow-100 text-yellow-700',
  ompotting: 'bg-orange-100 text-orange-700',
  herding: 'bg-purple-100 text-purple-700',
  stadiesjekk: 'bg-green-100 text-green-700',
  hypping: 'bg-amber-100 text-amber-700',
};

export default function PlanteDetaljPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const { plants, updatePlantStage, deletePlant } = usePlantsStore();
  const { tasks, deleteTasksForPlant } = useTasksStore();
  const { locations } = useSettingsStore();

  const [deleteOpen, setDeleteOpen] = useState(false);

  const plant = plants.find((p) => p.id === id);

  if (!plant) {
    return (
      <>
        <PageHeader title="Plantedetaljer" backHref="/planter" />
        <div className="p-4 text-center text-[#8FA882]">Planten ble ikke funnet.</div>
      </>
    );
  }

  const location = locations.find((l) => l.id === plant.locationId);
  const zone = location?.zones.find((z) => z.id === plant.zoneId);

  // Next 2 upcoming tasks for this plant (include past-snoozed tasks that are now due)
  const todayISO = toISODate(new Date());
  const plantTasks = tasks
    .filter(
      (t) =>
        t.plantId === plant.id &&
        !t.completedAt &&
        (!t.snoozedUntil || t.snoozedUntil < todayISO)
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 2);

  const next = nextStage(plant.growthStage);

  async function handleDelete() {
    await deleteTasksForPlant(plant!.id);
    await deletePlant(plant!.id);
    router.push('/planter');
  }

  async function handleStageAdvance() {
    if (!next) return;
    await updatePlantStage(plant!.id, next);
  }

  return (
    <>
      <PageHeader
        title={plant.commonName ?? plant.name}
        backHref="/planter"
        action={
          <Link href={`/planter/${plant.id}/rediger`}>
            <Pencil size={18} className="text-[#2D5016]" />
          </Link>
        }
      />

      <div className="pb-24 max-w-lg mx-auto">
        {/* Photo */}
        <div className="w-full aspect-square max-h-64 overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
          {plant.photo ? (
            <img
              src={plant.photo}
              alt={plant.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <Leaf size={64} className="text-[#7BAE4F]" />
          )}
        </div>

        <div className="px-4 py-4 flex flex-col gap-4">
          {/* Name + Latin */}
          <div>
            <h1 className="text-xl font-bold text-[#2D5016]">
              {plant.commonName ?? plant.name}
            </h1>
            {plant.latinName && (
              <p className="text-sm italic text-[#8FA882]">{plant.latinName}</p>
            )}
          </div>

          {/* Badges */}
          <div className="flex flex-wrap gap-2">
            <span className="text-sm px-3 py-1 rounded-full bg-green-100 text-green-700 font-medium">
              {stageLabel(plant.growthStage)}
            </span>
            <span className="text-sm px-3 py-1 rounded-full bg-[#F0F4EC] text-[#8FA882] font-medium border border-[#D4E0CC]">
              {plant.type.charAt(0).toUpperCase() + plant.type.slice(1)}
            </span>
          </div>

          {/* Stage advance banner */}
          {next && (
            <div className="bg-[#F0F4EC] border border-[#D4E0CC] rounded-xl p-3 flex items-center justify-between gap-2">
              <p className="text-sm text-[#2D5016]">
                Er <span className="font-semibold">{plant.commonName ?? plant.name}</span> klar
                for neste stadium?
              </p>
              <button
                onClick={handleStageAdvance}
                className="flex items-center gap-1 text-sm font-medium text-[#2D5016] bg-white border border-[#D4E0CC] rounded-lg px-2 py-1 hover:bg-[#D4E0CC] transition-colors whitespace-nowrap"
              >
                {stageLabel(next)} <ArrowRight size={14} />
              </button>
            </div>
          )}

          {/* Location info */}
          <div className="bg-white border border-[#D4E0CC] rounded-xl p-3 flex flex-col gap-1">
            <p className="text-xs text-[#8FA882] uppercase tracking-wide font-medium">Plassering</p>
            <p className="text-sm text-[#2D5016]">
              {location?.name ?? '—'}
              {zone ? ` → ${zone.name}` : ''}
            </p>
          </div>

          {/* Next tasks */}
          {plantTasks.length > 0 && (
            <div>
              <h2 className="text-sm font-bold text-[#2D5016] mb-2">Neste gjøremål</h2>
              <div className="flex flex-col gap-2">
                {plantTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between bg-white border border-[#D4E0CC] rounded-xl px-3 py-2"
                  >
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${TASK_BADGE_STYLES[t.type]}`}
                    >
                      {TASK_LABELS[t.type]}
                    </span>
                    <span className="text-xs text-[#8FA882]">{t.dueDate}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Gemini plan */}
          <GeminiPlanDisplay plan={plant.geminiPlan} isLoading={false} />

          {/* Photo history */}
          {plant.photoHistory.length > 0 && (
            <div>
              <h2 className="text-sm font-bold text-[#2D5016] mb-2">Veksthistorikk</h2>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {plant.photoHistory.map((entry, i) => (
                  <div key={i} className="flex-shrink-0">
                    <img
                      src={entry.photo}
                      alt={`${stageLabel(entry.stage)} – ${entry.date}`}
                      className="w-20 h-20 rounded-lg object-cover border border-[#D4E0CC]"
                    />
                    <p className="text-xs text-[#8FA882] text-center mt-0.5">
                      {stageLabel(entry.stage)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lifecycle history */}
          {plant.lifecycleHistory?.length > 0 && (
            <div>
              <h2 className="text-sm font-bold text-[#2D5016] mb-2">Historikk</h2>
              <ul className="flex flex-col gap-1.5">
                {[...plant.lifecycleHistory]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((event, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <div className="flex flex-col items-center shrink-0 mt-1">
                        <div className="w-2 h-2 rounded-full bg-[#7BAE4F]" />
                        {i < plant.lifecycleHistory.length - 1 && (
                          <div className="w-px flex-1 bg-[#D4E0CC] mt-1 min-h-4" />
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5 pb-2">
                        <span className="text-sm font-medium text-[#2D5016]">
                          {LIFECYCLE_EVENT_LABELS[event.type]}
                        </span>
                        <span className="text-xs text-[#8FA882]">
                          {formatLifecycleDate(event.date, event.datePrecision)}
                        </span>
                        {event.notes && (
                          <span className="text-xs text-[#5A7A40] italic">{event.notes}</span>
                        )}
                      </div>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Notes */}
          {plant.notes && (
            <div>
              <h2 className="text-sm font-bold text-[#2D5016] mb-1">Notater</h2>
              <p className="text-sm text-[#8FA882]">{plant.notes}</p>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <Button
              variant="outline"
              className="flex-1 h-10"
              onClick={() => router.push(`/planter/${plant.id}/rediger`)}
            >
              <Pencil size={14} className="mr-1" /> Rediger
            </Button>
            <Button
              variant="destructive"
              className="flex-1 h-10"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 size={14} className="mr-1" /> Slett plante
            </Button>
          </div>
        </div>
      </div>

      {/* Delete confirmation dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Slett plante</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-[#8FA882]">
            Er du sikker på at du vil slette{' '}
            <span className="font-semibold text-[#2D5016]">
              {plant.commonName ?? plant.name}
            </span>
            ? Dette kan ikke angres.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Avbryt
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Slett
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
