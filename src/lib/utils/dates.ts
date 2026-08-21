const NORSK_DAGER = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const NORSK_MNED = [
  'januar', 'februar', 'mars', 'april', 'mai', 'juni',
  'juli', 'august', 'september', 'oktober', 'november', 'desember',
];

export function formatNorwegianDate(date: Date): string {
  return `${date.getDate()}. ${NORSK_MNED[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatFullNorwegianDate(date: Date): string {
  const dag = NORSK_DAGER[date.getDay()];
  return `${dag.charAt(0).toUpperCase() + dag.slice(1)} ${date.getDate()}. ${NORSK_MNED[date.getMonth()]}`;
}

export function getNorwegianSeason(date: Date): string {
  const m = date.getMonth() + 1;
  if (m === 3) return 'Tidlig vår';
  if (m === 4) return 'Vår';
  if (m === 5) return 'Sen vår';
  if (m === 6) return 'Tidlig sommer';
  if (m === 7) return 'Sommer';
  if (m === 8) return 'Sen sommer';
  if (m === 9) return 'Tidlig høst';
  if (m >= 10 && m <= 11) return 'Høst';
  return 'Vinter';
}

export function getISOWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

export function formatDayLabel(date: Date, today: Date): string {
  if (isSameDay(date, today)) return 'I dag';
  const tomorrow = addDays(today, 1);
  if (isSameDay(date, tomorrow)) return 'I morgen';
  const dag = NORSK_DAGER[date.getDay()];
  return `${dag.charAt(0).toUpperCase() + dag.slice(1)} ${date.getDate()}. ${NORSK_MNED[date.getMonth()]}`;
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromISODate(s: string): Date {
  return new Date(s + 'T00:00:00');
}

export function formatLifecycleDate(date: string, precision: 'day' | 'month'): string {
  if (precision === 'month') {
    const [year, month] = date.split('-');
    return `${NORSK_MNED[parseInt(month) - 1]} ${year}`;
  }
  return formatNorwegianDate(fromISODate(date));
}

// Plant photo filenames are stamped `<plantId>-<uploadTimestampMs>.webp`
// (see /api/plants/[id]/photo) — this recovers an upload date without a
// separate stored field.
export function photoDateFromFilename(url: string): string | undefined {
  const match = url.match(/-(\d+)\.webp$/);
  if (!match) return undefined;
  return toISODate(new Date(parseInt(match[1], 10)));
}
