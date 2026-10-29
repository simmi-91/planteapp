import { Layers, X } from 'lucide-react';
import { useState } from 'react';
import { findGathers, type Gather } from '../../shared/gather';
import { relativeDay, type DueTask } from '../lib/tasks';

const KEY = 'planteapp.gatherDismissed';

type Dismissed = { day: string; keys: string[] };
const keyOf = (g: Gather) => `${g.taskType}:${g.target}:${g.count}`;

function read(today: string): Dismissed {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Dismissed | null;
    if (v?.day === today && Array.isArray(v.keys)) return v;
  } catch {
    // ingen lagring
  }
  return { day: today, keys: [] };
}

/** Forslag om å samle gjødsling/dusjing til én dag. Avviste forslag kommer ikke igjen samme dag. */
export function GatherSuggestion({ tasks, today, onGather }: { tasks: DueTask[]; today: string; onGather: (g: Gather) => void }) {
  const [dismissed, setDismissed] = useState(() => read(today));
  const shown = findGathers(tasks, today).filter((g) => !(dismissed.day === today && dismissed.keys.includes(keyOf(g))));
  if (!shown.length) return null;

  function dismiss(g: Gather) {
    const next = { day: today, keys: [...(dismissed.day === today ? dismissed.keys : []), keyOf(g)] };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // ingen lagring
    }
    setDismissed(next);
  }

  return (
    <ul className="space-y-2">
      {shown.map((g) => (
        <li key={keyOf(g)} className="flex items-center gap-2 rounded-3xl bg-surface p-2 pl-4">
          <Layers size={18} aria-hidden className="shrink-0" />
          <button onClick={() => onGather(g)} className="min-h-11 min-w-0 flex-1 text-left font-medium">
            Samle {g.taskType} til {relativeDay(g.target, today, false)} ({g.count})
          </button>
          <button
            aria-label={`Ikke foreslå å samle ${g.taskType} i dag`}
            onClick={() => dismiss(g)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
          >
            <X size={18} aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
