import type { TaskType } from '../db/schema';
import type { DueTask } from './due';

// Rene funksjoner for det daglige varselet (testes i notify.test.ts)

export type PushAction = 'vannet' | 'utsett';
export type PushPayload = {
  title: string;
  body: string;
  tag: string;
  url: string;
  actions: { action: PushAction; title: string }[];
};

const LABELS: Record<TaskType, string> = {
  vanning: 'Vanning',
  gjødsling: 'Gjødsling',
  ompotting: 'Ompotting',
  hypping: 'Hypping',
  dusjing: 'Dusjing',
  sprøyting: 'Sprøyting',
  beskjæring: 'Beskjæring',
  rotering: 'Rotering',
  rengjøring: 'Rengjøring',
  'vekk-opp': 'Vekk opp',
  egen: 'Egen oppgave',
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** «Monstera, Ficus og Calathea» eller «Monstera, Ficus, Calathea og 4 til» */
function names(list: string[], max = 3) {
  if (list.length <= max) return list.length > 1 ? `${list.slice(0, -1).join(', ')} og ${list.at(-1)}` : (list[0] ?? '');
  return `${list.slice(0, max).join(', ')} og ${list.length - max} til`;
}

/** Varselteksten for dagens oppgaver. Null hvis ingenting forfaller. */
export function dailySummary(tasks: DueTask[], frostLine?: string | null): PushPayload | null {
  if (!tasks.length) return frostLine ? { title: frostLine, body: '', tag: 'daglig', url: '/', actions: [] } : null;
  // Flere planter kan hete det samme («Tomat»): tell planter, men vis hvert navn én gang
  const watering = tasks.filter((t) => t.taskType === 'vanning');
  const waterCount = new Set(watering.map((t) => t.plantId)).size;
  const water = [...new Set(watering.map((t) => t.plantName))];
  const groups = new Map<string, string[]>();
  for (const t of tasks) {
    if (t.taskType === 'vanning') continue;
    const label = (t.taskType === 'egen' && t.customLabel) || LABELS[t.taskType];
    groups.set(label, [...(groups.get(label) ?? []), t.plantName]);
  }

  const lines: string[] = [];
  if (waterCount) lines.push(names(water));
  if (frostLine) lines.push(frostLine);
  for (const [label, plants] of groups) {
    const unique = [...new Set(plants)];
    lines.push(`${label}: ${plants.length > 3 ? plural(plants.length, 'plante', 'planter') : names(unique)}`);
  }
  const title = waterCount
    ? `${plural(waterCount, 'plante', 'planter')} trenger vann`
    : `${plural(tasks.length, 'oppgave', 'oppgaver')} i dag`;

  const actions: PushPayload['actions'] = [];
  if (waterCount) actions.push({ action: 'vannet', title: 'Vannet ✓' });
  actions.push({ action: 'utsett', title: 'Utsett' });
  return { title, body: lines.join('\n'), tag: 'daglig', url: '/', actions };
}

/** Klokka (HH:MM) og datoen i tidssonen */
export function localNow(now: Date, timezone: string) {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  return { time, today: now.toLocaleDateString('sv-SE', { timeZone: timezone }) };
}

/** Dagens varsel skal sendes når klokka har passert notifyTime og det ikke er sendt i dag */
export function shouldNotify(now: Date, timezone: string, notifyTime: string, lastNotifiedOn: string | null) {
  const { time, today } = localNow(now, timezone);
  return { send: time >= notifyTime && lastNotifiedOn !== today, today };
}
