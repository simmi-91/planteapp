import { Plane, X } from 'lucide-react';
import { useState } from 'react';
import { relativeDay, type TasksResponse } from '../lib/tasks';

const KEY = 'planteapp.welcomeBack';
const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/** Øverst på I dag: borte-banner, «Velkommen hjem» og antall planter på ferie */
export function VacationBanner({ data }: { data: TasksResponse }) {
  const { today, away, welcomeBack, vacationPlants } = data;
  const [dismissed, setDismissed] = useState(read);

  return (
    <>
      {away && (
        <div className="flex items-center gap-3 rounded-3xl bg-surface p-4" role="status">
          <Plane size={20} aria-hidden className="shrink-0" />
          <p className="min-w-0 flex-1">
            <span className="font-medium">Du er borte til {relativeDay(away.until, today)}</span>
            <span className="block text-sm text-subtle">Vanning, gjødsling og dusjing er skjult til du er hjemme.</span>
          </p>
        </div>
      )}
      {welcomeBack && dismissed !== welcomeBack.until && (
        <div className="flex items-center gap-3 rounded-3xl bg-surface p-4" role="status">
          <p className="min-w-0 flex-1 font-medium">
            Velkommen hjem: {welcomeBack.count} {welcomeBack.count === 1 ? 'oppgave' : 'oppgaver'} ventet
          </p>
          <button
            aria-label="Lukk"
            onClick={() => {
              try {
                localStorage.setItem(KEY, welcomeBack.until);
              } catch {
                // ingen lagring
              }
              setDismissed(welcomeBack.until);
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      )}
      {vacationPlants > 0 && (
        <p className="px-1 text-sm text-subtle">
          På ferie: {vacationPlants} {vacationPlants === 1 ? 'plante' : 'planter'}
        </p>
      )}
    </>
  );
}
