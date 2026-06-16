const NORSK_DAGER = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const NORSK_MNED = [
  'januar', 'februar', 'mars', 'april', 'mai', 'juni',
  'juli', 'august', 'september', 'oktober', 'november', 'desember',
];

export function formatNorwegianDate(date: Date): string {
  return `${date.getDate()}. ${NORSK_MNED[date.getMonth()]} ${date.getFullYear()}`;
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
