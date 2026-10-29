import { useCallback, useState } from 'react';
import { daysBetween, type DueTask } from './tasks';

// Vannkanne-modus: gjødselen i kanna huskes på enheten, men bare resten av dagen

const KEY = 'planteapp_vannkanne';

function load(today: string): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { date?: string; fertilizerId?: string } | null;
    return v?.date === today && v.fertilizerId ? v.fertilizerId : null;
  } catch {
    return null;
  }
}

/** Valgt gjødsel i kanna i dag, eller null når modusen er av */
export function useWateringCan(today: string) {
  const [id, setId] = useState<string | null>(() => load(today));
  const set = useCallback(
    (fertilizerId: string | null) => {
      setId(fertilizerId);
      try {
        if (fertilizerId) localStorage.setItem(KEY, JSON.stringify({ date: today, fertilizerId }));
        else localStorage.removeItem(KEY);
      } catch {
        // Lagring er en bekvemmelighet; modusen virker uten
      }
    },
    [today],
  );
  // Datoen har gått siden siden ble åpnet: modusen er av
  return [id && load(today) === id ? id : null, set] as const;
}

/** Oppgave av gitt type for samme plante med frist senest i dag + `days` */
export function partnerTask(all: DueTask[], task: DueTask, type: 'vanning' | 'gjødsling', today: string, days: number) {
  return all.find(
    (t) => t.plantId === task.plantId && t.taskType === type && t.scheduleId !== task.scheduleId && daysBetween(today, t.due) <= days,
  );
}

export type PotGroup = { potId: string; potName: string; tasks: DueTask[] };

/** Forfalte gjødslinger for planter som deler potte (minst 2) trekkes ut til én rad per potte */
export function splitPotFertilizing(list: DueTask[], today: string) {
  const byPot = new Map<string, DueTask[]>();
  for (const t of list) {
    if (t.taskType !== 'gjødsling' || !t.potId || t.due > today) continue;
    byPot.set(t.potId, [...(byPot.get(t.potId) ?? []), t]);
  }
  const pots: PotGroup[] = [];
  const grouped = new Set<string>();
  for (const [potId, tasks] of byPot) {
    if (new Set(tasks.map((t) => t.plantId)).size < 2) continue;
    tasks.forEach((t) => grouped.add(t.scheduleId));
    pots.push({ potId, potName: tasks[0].potName ?? 'Potte', tasks });
  }
  pots.sort((a, b) => a.potName.localeCompare(b.potName, 'nb'));
  return { rest: list.filter((t) => !grouped.has(t.scheduleId)), pots };
}
