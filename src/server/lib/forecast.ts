// Rene utregninger av met.no-responsen (uten database, testes i weather.test.ts)

export const FROST_LIMIT = 2; // °C
export const RAIN_LIMIT = 5; // mm

// ── Rå respons ──────────────────────────────────────────────────────

type Period = { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
export type MetEntry = {
  time: string;
  data: {
    instant: { details: { air_temperature?: number; cloud_area_fraction?: number } };
    next_1_hours?: Period;
    next_6_hours?: Period;
    next_12_hours?: Period;
  };
};
export type MetResponse = { properties: { timeseries: MetEntry[] } };

// ── Utregning (rene funksjoner, testes i weather.test.ts) ───────────

export type DayWeather = { date: string; min: number; max: number; precipMm: number; symbol: string | null };
export type Frost = { minTemp: number; at: string };
export type Forecast = { days: DayWeather[]; frost: Frost | null; rain: { next24hMm: number } };

const round1 = (n: number) => Math.round(n * 10) / 10;
const dayIn = (iso: string, tz: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: tz });
const hourIn = (iso: string, tz: string) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso)));
const precipOf = (e: MetEntry) => e.data.next_1_hours?.details?.precipitation_amount ?? e.data.next_6_hours?.details?.precipitation_amount ?? 0;

/** Dagene fra og med i dag (maks `count`), frost de neste 48 timene og regn de neste 24 timene */
export function computeForecast(res: MetResponse, now: Date, tz: string, count = 4): Forecast {
  const series = res.properties.timeseries.filter((e) => new Date(e.time).getTime() > now.getTime() - 3600_000);
  const byDay = new Map<string, MetEntry[]>();
  for (const e of series) {
    const d = dayIn(e.time, tz);
    byDay.set(d, [...(byDay.get(d) ?? []), e]);
  }

  const days: DayWeather[] = [];
  for (const [date, entries] of [...byDay].sort(([a], [b]) => a.localeCompare(b)).slice(0, count)) {
    const temps = entries.map((e) => e.data.instant.details.air_temperature).filter((t): t is number => t != null);
    if (!temps.length) continue;
    // Timesvarsel først, deretter 6-timers (hver 6. time lenger frem): summen blir dagens nedbør
    const precip = entries.reduce((sum, e) => sum + precipOf(e), 0);
    // Symbolet fra tidspunktet nærmest kl. 12
    const mid = entries.reduce((best, e) => (Math.abs(hourIn(e.time, tz) - 12) < Math.abs(hourIn(best.time, tz) - 12) ? e : best));
    const d = mid.data;
    days.push({
      date,
      min: Math.round(Math.min(...temps)),
      max: Math.round(Math.max(...temps)),
      precipMm: round1(precip),
      symbol: d.next_6_hours?.summary?.symbol_code ?? d.next_1_hours?.summary?.symbol_code ?? d.next_12_hours?.summary?.symbol_code ?? null,
    });
  }

  let frost: Frost | null = null;
  const frostEnd = now.getTime() + 48 * 3600_000;
  const rainEnd = now.getTime() + 24 * 3600_000;
  let next24 = 0;
  for (const e of series) {
    const t = new Date(e.time).getTime();
    const temp = e.data.instant.details.air_temperature;
    if (t <= frostEnd && temp != null && temp < FROST_LIMIT && (!frost || temp < frost.minTemp)) frost = { minTemp: Math.round(temp), at: e.time };
    if (t < rainEnd) next24 += precipOf(e);
  }
  return { days, frost, rain: { next24hMm: round1(next24) } };
}

const WEEKDAYS = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const weekdayIn = (d: Date, tz: string) => WEEKDAYS[new Date(`${d.toLocaleDateString('sv-SE', { timeZone: tz })}T12:00:00Z`).getUTCDay()];

/** Datoen frosten hører til (natt til …): kveld regnes til neste morgen */
export function frostDate(at: string, tz: string) {
  const d = new Date(at);
  return (hourIn(at, tz) >= 18 ? new Date(d.getTime() + 12 * 3600_000) : d).toLocaleDateString('sv-SE', { timeZone: tz });
}

/** «Frost natt til fredag (−3 °C): 5 uteplanter». Kveld og natt regnes til neste morgen. */
export function frostLine(frost: Frost, plantCount: number, tz: string, severe = false) {
  const at = new Date(frost.at);
  const hour = hourIn(frost.at, tz);
  const when = hour < 10 ? `natt til ${weekdayIn(at, tz)}` : hour >= 18 ? `natt til ${weekdayIn(new Date(at.getTime() + 12 * 3600_000), tz)}` : weekdayIn(at, tz);
  const plants = plantCount ? `: ${plantCount} ${plantCount === 1 ? 'uteplante' : 'uteplanter'}` : '';
  return `${severe ? 'Streng frost' : 'Frost'} ${when} (${String(frost.minTemp).replace('-', '−')} °C)${plants}`;
}


/** Skydekke (0–100 %) og symbol akkurat nå, fra tidsserien som ligger nærmest tidspunktet */
export function conditionsAt(met: MetResponse, now = Date.now()) {
  const series = met.properties.timeseries;
  if (!series.length) return null;
  const e = series.reduce((best, x) => (Math.abs(Date.parse(x.time) - now) < Math.abs(Date.parse(best.time) - now) ? x : best));
  const cloud = e.data.instant.details.cloud_area_fraction;
  return {
    cloudCover: cloud == null ? null : Math.round(cloud),
    symbol: e.data.next_1_hours?.summary?.symbol_code ?? e.data.next_6_hours?.summary?.symbol_code ?? null,
  };
}
