'use client';

import { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Leaf, Pencil, Trash2, Archive, Plus, Undo2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CheckInDialog } from '@/components/tasks/CheckInDialog';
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
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { toISODate, formatLifecycleDate } from '@/lib/utils/dates';
import { TaskType, CareTask, LIFECYCLE_EVENT_LABELS, PlantLifecycleEventType, PlantLifecycleEvent } from '@/lib/types';

const TASK_LABELS: Record<TaskType, string> = {
  vanning: 'Vanning',
  gjødsling: 'Gjødsling',
  ompotting: 'Ompotting',
  hypping: 'Hypping',
  sprøyting: 'Sprøyting',
  beskjæring: 'Beskjæring',
};

const TASK_BADGE_STYLES: Record<TaskType, string> = {
  vanning: 'bg-blue-100 text-blue-700',
  gjødsling: 'bg-yellow-100 text-yellow-700',
  ompotting: 'bg-orange-100 text-orange-700',
  hypping: 'bg-amber-100 text-amber-700',
  sprøyting: 'bg-cyan-100 text-cyan-700',
  beskjæring: 'bg-lime-100 text-lime-700',
};

export default function PlanteDetaljPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const { plants, updatePlant, updatePlantStatus, deletePlant, archivePlant } = usePlantsStore();
  const { tasks, deleteTasksForPlant, completeTask, uncompleteTask, setTasks } = useTasksStore();
  const { locations, fertilizers } = useSettingsStore();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [doNowType, setDoNowType] = useState<TaskType>('vanning');
  const [doNowOpen, setDoNowOpen] = useState(false);
  const [archiveNote, setArchiveNote] = useState('');
  const [archiving, setArchiving] = useState(false);
  const [logEventOpen, setLogEventOpen] = useState(false);
  const [logEventType, setLogEventType] = useState<PlantLifecycleEventType>('annet');
  const [logEventDate, setLogEventDate] = useState(() => toISODate(new Date()));
  const [logEventNote, setLogEventNote] = useState('');
  const [logEventSaving, setLogEventSaving] = useState(false);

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

  async function handleDelete() {
    await deleteTasksForPlant(plant!.id);
    await deletePlant(plant!.id);
    router.push('/planter');
  }

  async function handleDoNow(note?: string, fertilizerUsed?: string, date?: string) {
    const existing = tasks.find(
      (t) => t.plantId === plant!.id && t.type === doNowType && !t.completedAt
    );
    if (existing) {
      await completeTask(existing.id, plant!, note, fertilizerUsed, date);
    } else {
      const dueDate = date ?? toISODate(new Date());
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plantId: plant!.id, type: doNowType, dueDate }),
      });
      const newTask: CareTask = await res.json();
      setTasks([...tasks, newTask]);
      await completeTask(newTask.id, plant!, note, fertilizerUsed, date);
    }
  }

  async function handleLogEvent() {
    setLogEventSaving(true);
    try {
      const newEvent: PlantLifecycleEvent = {
        type: logEventType,
        date: logEventDate,
        datePrecision: 'day',
        notes: logEventNote.trim() || undefined,
      };
      await updatePlant(plant!.id, {
        lifecycleHistory: [...(plant!.lifecycleHistory ?? []), newEvent],
      });
      setLogEventOpen(false);
      setLogEventNote('');
      setLogEventType('annet');
    } finally {
      setLogEventSaving(false);
    }
  }

  async function handleArchive() {
    setArchiving(true);
    try {
      await deleteTasksForPlant(plant!.id);
      await archivePlant(plant!.id, archiveNote.trim() || undefined);
      router.push('/planter');
    } finally {
      setArchiving(false);
    }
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
            {plant.status === 'dvale' && (
              <span className="text-sm px-3 py-1 rounded-full bg-blue-100 text-blue-700 font-medium">
                I dvale
              </span>
            )}
            <span className="text-sm px-3 py-1 rounded-full bg-[#F0F4EC] text-[#8FA882] font-medium border border-[#D4E0CC]">
              {plant.type.charAt(0).toUpperCase() + plant.type.slice(1)}
            </span>
          </div>

          {/* Status toggle for stauder */}
          {plant.type === 'staude' && (
            <button
              onClick={() => updatePlantStatus(plant.id, plant.status === 'dvale' ? 'aktiv' : 'dvale')}
              className={`self-start text-sm font-medium px-4 py-2 rounded-lg border transition-colors ${
                plant.status === 'dvale'
                  ? 'bg-green-50 text-green-700 border-green-300 hover:bg-green-100'
                  : 'bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100'
              }`}
            >
              {plant.status === 'dvale' ? 'Aktiver plante' : 'Sett i dvale'}
            </button>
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

          {/* Notes */}
          {plant.notes && (
            <div>
              <h2 className="text-sm font-bold text-[#2D5016] mb-1">Notater</h2>
              <p className="text-sm text-[#8FA882]">{plant.notes}</p>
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
                      alt={`${entry.stage ?? ''} – ${entry.date}`}
                      className="w-20 h-20 rounded-lg object-cover border border-[#D4E0CC]"
                    />
                    {entry.stage && (
                      <p className="text-xs text-[#8FA882] text-center mt-0.5">
                        {entry.stage}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lifecycle history */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-bold text-[#2D5016]">Historikk</h2>
              <button
                onClick={() => { setLogEventDate(toISODate(new Date())); setLogEventOpen(true); }}
                className="flex items-center gap-1 text-xs text-[#7BAE4F] font-medium hover:text-[#2D5016] transition-colors"
              >
                <Plus size={14} /> Logg hendelse
              </button>
            </div>
            {(plant.lifecycleHistory?.length ?? 0) > 0 ? (
              <ul className="flex flex-col gap-1.5">
                {[...plant.lifecycleHistory]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((event, i) => (
                    <li key={i} className="flex items-start gap-3 group">
                      <div className="flex flex-col items-center shrink-0 mt-1">
                        <div className="w-2 h-2 rounded-full bg-[#7BAE4F]" />
                        {i < plant.lifecycleHistory.length - 1 && (
                          <div className="w-px flex-1 bg-[#D4E0CC] mt-1 min-h-4" />
                        )}
                      </div>
                      <div className="flex-1 flex flex-col gap-0.5 pb-2">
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
                      <button
                        onClick={() => {
                          const updated = plant.lifecycleHistory.filter(
                            (e) => !(e.date === event.date && e.type === event.type && e.notes === event.notes)
                          );
                          updatePlant(plant.id, { lifecycleHistory: updated });
                        }}
                        className="shrink-0 p-1 text-[#D4E0CC] hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                        aria-label="Slett hendelse"
                      >
                        <Trash2 size={13} />
                      </button>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-sm text-[#8FA882]">Ingen hendelser logget ennå.</p>
            )}
          </div>

          {/* Gjør nå */}
          <div className="bg-white border border-[#D4E0CC] rounded-xl p-3 flex flex-col gap-2">
            <p className="text-xs text-[#8FA882] uppercase tracking-wide font-medium">Gjør nå</p>
            <div className="flex gap-2">
              <Select
                value={doNowType}
                onValueChange={(v) => setDoNowType(v as TaskType)}
              >
                <SelectTrigger className="flex-1 h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(TASK_LABELS) as TaskType[]).map((type) => (
                    <SelectItem key={type} value={type}>
                      {TASK_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-9 px-4"
                onClick={() => setDoNowOpen(true)}
              >
                Gjør nå
              </Button>
            </div>
          </div>

          {/* Logg */}
          {(() => {
            const completedTasks = tasks
              .filter((t) => t.plantId === plant.id && t.completedAt)
              .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!));
            if (completedTasks.length === 0) return null;
            return (
              <div>
                <h2 className="text-sm font-bold text-[#2D5016] mb-2">Logg</h2>
                <div className="bg-white border border-[#D4E0CC] rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#D4E0CC] bg-[#F0F4EC]">
                        <th className="text-left px-3 py-2 text-xs font-medium text-[#8FA882]">Dato</th>
                        <th className="text-left px-3 py-2 text-xs font-medium text-[#8FA882]">Gjøremål</th>
                        <th className="text-left px-3 py-2 text-xs font-medium text-[#8FA882]">Info</th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {completedTasks.map((t) => {
                        const fertName = t.fertilizerUsed
                          ? (fertilizers.find((f) => f.id === t.fertilizerUsed)?.name ?? t.fertilizerUsed)
                          : null;
                        const dateStr = new Date(t.completedAt!).toLocaleDateString('nb-NO', {
                          day: '2-digit', month: '2-digit', year: 'numeric',
                        });
                        const info = [fertName, t.note].filter(Boolean).join(' · ');
                        return (
                          <tr key={t.id} className="border-b border-[#D4E0CC] last:border-b-0 group">
                            <td className="px-3 py-2 text-xs text-[#8FA882] whitespace-nowrap">{dateStr}</td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TASK_BADGE_STYLES[t.type]}`}>
                                {TASK_LABELS[t.type]}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-xs text-[#5A7A40]">{info || '—'}</td>
                            <td className="pr-2 text-right">
                              <button
                                onClick={() => uncompleteTask(t.id)}
                                className="p-1 text-[#D4E0CC] hover:text-[#8FA882] transition-colors opacity-0 group-hover:opacity-100"
                                aria-label="Angre"
                                title="Angre"
                              >
                                <Undo2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* Actions */}
          <div className="flex gap-2 pt-2 flex-wrap">
            <Button
              variant="outline"
              className="flex-1 h-10 min-w-24"
              onClick={() => router.push(`/planter/${plant.id}/rediger`)}
            >
              <Pencil size={14} className="mr-1" /> Rediger
            </Button>
            <Button
              variant="outline"
              className="flex-1 h-10 min-w-28 text-amber-700 border-amber-300 hover:bg-amber-50"
              onClick={() => setArchiveOpen(true)}
            >
              <Archive size={14} className="mr-1" /> Avslutt sesong
            </Button>
            <Button
              variant="destructive"
              className="flex-1 h-10 min-w-24"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 size={14} className="mr-1" /> Slett
            </Button>
          </div>
        </div>
      </div>

      <CheckInDialog
        open={doNowOpen}
        onClose={() => setDoNowOpen(false)}
        taskType={doNowType}
        fertilizers={doNowType === 'gjødsling' ? fertilizers : undefined}
        onConfirm={handleDoNow}
      />

      {/* Log event dialog */}
      <Dialog open={logEventOpen} onOpenChange={(o) => { if (!o) { setLogEventOpen(false); setLogEventNote(''); } }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Logg hendelse</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 py-1">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[#2D5016]">Hendelse</label>
              <Select value={logEventType} onValueChange={(v) => setLogEventType(v as PlantLifecycleEventType)}>
                <SelectTrigger className="w-full h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(LIFECYCLE_EVENT_LABELS) as PlantLifecycleEventType[]).map((type) => (
                    <SelectItem key={type} value={type}>
                      {LIFECYCLE_EVENT_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[#2D5016]">Dato</label>
              <Input
                type="date"
                value={logEventDate}
                max={toISODate(new Date())}
                onChange={(e) => setLogEventDate(e.target.value)}
                className="h-9"
              />
            </div>
            <Textarea
              placeholder="Merknad (valgfritt)…"
              value={logEventNote}
              onChange={(e) => setLogEventNote(e.target.value)}
              className="min-h-16 resize-none"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setLogEventOpen(false); setLogEventNote(''); }}>
              Avbryt
            </Button>
            <Button
              className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80"
              onClick={handleLogEvent}
              disabled={logEventSaving || !logEventDate}
            >
              {logEventSaving ? 'Lagrer…' : 'Lagre'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Archive dialog */}
      <Dialog open={archiveOpen} onOpenChange={(o) => { if (!o) { setArchiveOpen(false); setArchiveNote(''); } }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Avslutt sesong</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-[#8FA882]">
            <span className="font-semibold text-[#2D5016]">{plant.commonName ?? plant.name}</span> flyttes
            til arkivet og alle aktive oppgaver slettes. Du kan gjenopprette planten senere.
          </p>
          <Textarea
            placeholder="Merknad (valgfritt) — f.eks. «God høst!»"
            value={archiveNote}
            onChange={(e) => setArchiveNote(e.target.value)}
            className="min-h-16 resize-none"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => { setArchiveOpen(false); setArchiveNote(''); }}>
              Avbryt
            </Button>
            <Button
              className="bg-amber-700 text-white hover:bg-amber-800"
              onClick={handleArchive}
              disabled={archiving}
            >
              {archiving ? 'Arkiverer…' : 'Avslutt sesong'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
