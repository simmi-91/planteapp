// Når frost er verdt et varsel. Ren logikk uten db, testes i frostCore.test.ts.
// Varsles når frosten er ny (ingen frostnatt de siste nettene før) eller streng (klart kaldere enn
// det som er målt eller meldt de siste ukene). Ellers er det stabilt kaldt, og varselet blir bare støy.

export const FROST = {
  /** Uten frost disse nettene før er frosten ny */
  mildNights: 5,
  /** Nettene som teller for «så kaldt har det vært» */
  lookbackNights: 14,
  /** Så mange grader under den kaldeste natten er streng frost */
  severeDrop: 5,
  /** Første gang under dette (siste ukene) er også streng frost */
  hardFrost: -10,
} as const;

/** Laveste temperatur natt til `date` (målt eller meldt) */
export type Night = { date: string; min: number };
export type FrostReason = 'ny' | 'streng';

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Skal frost natt til `date` (laveste `temp`) varsles? Bare nettene før `date` teller. */
export function frostNotice(nights: Night[], date: string, temp: number): FrostReason | null {
  if (temp > 0) return null;
  const before = nights.filter((n) => n.date < date && n.date >= shift(date, -FROST.lookbackNights));
  const mildFrom = shift(date, -FROST.mildNights);
  if (!before.some((n) => n.date >= mildFrom && n.min <= 0)) return 'ny';
  const coldest = Math.min(...before.map((n) => n.min));
  if (temp <= coldest - FROST.severeDrop || (temp <= FROST.hardFrost && coldest > FROST.hardFrost)) return 'streng';
  return null;
}

/** Laveste per dato fra flere kilder (målt per sted, meldt) */
export function mergeNights(rows: { date: string; min: number | null }[]): Night[] {
  const byDate = new Map<string, number>();
  for (const r of rows) {
    if (r.min == null) continue;
    const prev = byDate.get(r.date);
    if (prev == null || r.min < prev) byDate.set(r.date, r.min);
  }
  return [...byDate].map(([date, min]) => ({ date, min }));
}
