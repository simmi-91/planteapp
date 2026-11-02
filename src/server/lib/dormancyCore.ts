// Forslag om dvale, arkivering og oppvåkning for planter som står ute, fra målte døgnverdier (Netatmo).
// Ren logikk uten db, testes i dormancyCore.test.ts. Forslagene gjøres aldri automatisk.

export const AUTUMN_MONTHS = [9, 10, 11, 12];
/** Høst: snittet av døgnsnittene under dette (°C) */
export const AUTUMN_TEMP = 5;
export const SPRING_MONTHS = [2, 3, 4, 5, 6];
/** Vår: snittet over dette (°C) */
export const SPRING_TEMP = 8;
/** De siste hele dagene (ikke i dag, den er ufullstendig) */
export const WINDOW_DAYS = 7;
export const MIN_DAYS = 5;
/** Målt frost: laveste temperatur ved eller under dette (°C) */
export const FROST_TEMP = 0;

export const DORMANCY_KINDS = ['dvale', 'arkiver', 'vekk'] as const;
export type DormancyKind = (typeof DORMANCY_KINDS)[number];

export type DormancyPlant = {
  id: string;
  name: string;
  lifespan: 'staude' | 'ettårig' | null;
  status: 'aktiv' | 'dvale';
  wakeUpOn: string | null;
  locationId: string;
  locationName: string;
};
export type ClimateDay = { date: string; tempAvg: number | null; tempMin: number | null };
export type DormancySuggestion = {
  plantId: string;
  plantName: string;
  locationId: string;
  locationName: string;
  kind: DormancyKind;
  reason: string;
};

const MONTHS = ['jan.', 'feb.', 'mars', 'apr.', 'mai', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
const nb1 = (n: number) => n.toLocaleString('nb-NO', { maximumFractionDigits: 1 }).replace('-', '−');
const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dayMonth = (date: string) => `${Number(date.slice(8, 10))}. ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

/** Første dato i de siste 7 hele dagene */
export const windowStart = (today: string) => shift(today, -WINDOW_DAYS);

type Verdict = { avg: number; frost: { date: string; temp: number } | null } | null;

/** Forslag for planter ute. `byLocation` har døgnverdier per sted; steder med for lite data gir ingen forslag. */
export function suggestDormancy(plants: DormancyPlant[], byLocation: Map<string, ClimateDay[]>, today: string): DormancySuggestion[] {
  const month = Number(today.slice(5, 7));
  const autumn = AUTUMN_MONTHS.includes(month);
  const spring = SPRING_MONTHS.includes(month);
  if (!autumn && !spring) return [];

  const from = windowStart(today);
  const cache = new Map<string, Verdict>();
  const climate = (locationId: string): Verdict => {
    if (cache.has(locationId)) return cache.get(locationId)!;
    const days = (byLocation.get(locationId) ?? []).filter((d) => d.date >= from && d.date < today && d.tempAvg != null);
    let v: Verdict = null;
    if (days.length >= MIN_DAYS) {
      const coldest = days.filter((d) => d.tempMin != null && d.tempMin <= FROST_TEMP).sort((a, b) => a.tempMin! - b.tempMin!)[0];
      v = {
        avg: days.reduce((s, d) => s + d.tempAvg!, 0) / days.length,
        frost: coldest ? { date: coldest.date, temp: coldest.tempMin! } : null,
      };
    }
    cache.set(locationId, v);
    return v;
  };

  const out: DormancySuggestion[] = [];
  for (const p of plants) {
    const c = climate(p.locationId);
    if (!c) continue;
    const base = { plantId: p.id, plantName: p.name, locationId: p.locationId, locationName: p.locationName };
    const avgText = `Snitt ${nb1(Math.round(c.avg * 10) / 10)} °C på ${p.locationName} siste ${WINDOW_DAYS} dager`;
    if (autumn && p.status === 'aktiv' && p.lifespan) {
      const kind = p.lifespan === 'staude' ? 'dvale' : 'arkiver';
      if (c.frost) out.push({ ...base, kind, reason: `Målt frost (${nb1(c.frost.temp)} °C) natt til ${dayMonth(c.frost.date)} på ${p.locationName}` });
      else if (c.avg < AUTUMN_TEMP) out.push({ ...base, kind, reason: avgText });
    } else if (spring && p.status === 'dvale' && c.avg > SPRING_TEMP && !(p.wakeUpOn && p.wakeUpOn <= today)) {
      out.push({ ...base, kind: 'vekk', reason: avgText });
    }
  }
  return out;
}

const names = (xs: string[]) => {
  const u = [...new Set(xs)];
  return u.length < 2 ? u.join('') : `${u.slice(0, -1).join(', ')} og ${u.at(-1)}`;
};
const group = (xs: DormancySuggestion[], kind: DormancyKind) => {
  const list = xs.filter((x) => x.kind === kind).map((x) => x.plantName);
  return list.length > 3 ? `${list.length} planter` : names(list);
};

/** Linjer til morgenvarselet (tom liste uten forslag) */
export function dormancyLines(suggestions: DormancySuggestion[]): string[] {
  const lines: string[] = [];
  const dvale = group(suggestions, 'dvale');
  const arkiver = group(suggestions, 'arkiver');
  const vekk = group(suggestions, 'vekk');
  if (dvale) lines.push(`${dvale} går trolig i dvale nå (se I dag)`);
  if (arkiver) lines.push(`${arkiver}: sesongen er over`);
  if (vekk) lines.push(`${vekk} kan vekkes`);
  return lines;
}
