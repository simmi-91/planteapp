// Samle oppgaver: ren logikk, brukes av I dag-siden og testes i gather.test.ts

export const GATHER_TYPES = ['gjødsling', 'dusjing'] as const;
export type GatherType = (typeof GATHER_TYPES)[number];

export const GATHER_MIN = 3;
/** Ser så langt frem (dager fra i dag) etter oppgaver å samle */
export const GATHER_WINDOW = 4;
/** Ingen oppgave utsettes mer enn dette */
export const GATHER_MAX_DELAY = 3;

export type Gather = {
  taskType: GatherType;
  /** Dagen oppgavene samles til */
  target: string;
  /** Alle oppgavene som havner på måldagen (også de som allerede ligger der) */
  count: number;
  /** Oppgavene som må utsettes til måldagen */
  scheduleIds: string[];
};

type Item = { scheduleId: string; taskType: string; due: string };

function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Forslag per type: minst 3 oppgaver med frist i dag … i dag+4. Måldagen er den seneste fristen,
 * men aldri mer enn 3 dager etter den tidligste, så ingen utsettes mer enn 3 dager.
 * Oppgaver med frist etter måldagen er ikke med. Etterslep (frist før i dag) regnes ikke med.
 */
export function findGathers(tasks: Item[], today: string): Gather[] {
  const last = addDays(today, GATHER_WINDOW);
  const result: Gather[] = [];
  for (const taskType of GATHER_TYPES) {
    const group = tasks.filter((t) => t.taskType === taskType && t.due >= today && t.due <= last);
    if (group.length < GATHER_MIN) continue;
    const dues = group.map((t) => t.due).sort();
    const target = [dues.at(-1)!, addDays(dues[0], GATHER_MAX_DELAY)].sort()[0];
    const gathered = group.filter((t) => t.due <= target);
    const moving = gathered.filter((t) => t.due < target);
    if (gathered.length < GATHER_MIN || !moving.length) continue;
    result.push({ taskType, target, count: gathered.length, scheduleIds: moving.map((t) => t.scheduleId) });
  }
  return result;
}
