import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { undoBulk } from '../lib/bulk';
import type { DueTask } from '../lib/tasks';
import { BulkBar, BulkSheet, PlantPickRow, RoomPick, type PickPlant } from './BulkCare';

/** Valgmodus på I dag: planter med oppgaver i dag, gruppert på rom */
export function BulkToday({
  tasks,
  today,
  onExit,
  showToast,
  failed,
}: {
  tasks: DueTask[];
  today: string;
  onExit: () => void;
  showToast: (message: string, onUndo?: () => Promise<void>) => void;
  failed: () => void;
}) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState(new Set<string>());
  const [sheet, setSheet] = useState(false);

  const rooms = new Map<string, Map<string, PickPlant>>();
  for (const t of [...tasks].sort((a, b) => (a.zoneName ?? '').localeCompare(b.zoneName ?? '', 'nb') || a.plantName.localeCompare(b.plantName, 'nb'))) {
    const room = t.locationName ?? 'Uten rom';
    const plants = rooms.get(room) ?? new Map<string, PickPlant>();
    plants.set(t.plantId, { id: t.plantId, name: t.plantName, sub: t.zoneName, photoId: t.photoId });
    rooms.set(room, plants);
  }
  const sorted = [...rooms].sort(([a], [b]) => (a === 'Uten rom' ? 1 : b === 'Uten rom' ? -1 : a.localeCompare(b, 'nb')));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <>
      {sorted.map(([room, plants]) => (
        <div key={room} className="rounded-3xl bg-surface p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              {room} <span className="font-normal text-subtle">· {plants.size}</span>
            </h2>
            <RoomPick ids={[...plants.keys()]} selected={selected} onChange={setSelected} />
          </div>
          <ul className="-mx-2">
            {[...plants.values()].map((p) => (
              <li key={p.id}>
                <PlantPickRow plant={p} checked={selected.has(p.id)} onToggle={() => toggle(p.id)} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="h-16" aria-hidden />
      <BulkBar count={selected.size} onCancel={onExit} onNext={() => setSheet(true)} />
      {sheet && (
        <BulkSheet
          plantIds={[...selected]}
          today={today}
          onClose={() => setSheet(false)}
          onError={failed}
          onDone={(eventIds, message) => {
            setSheet(false);
            onExit();
            showToast(message, () => undoBulk(qc, eventIds));
          }}
        />
      )}
    </>
  );
}
