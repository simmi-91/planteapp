// Rene hjelpefunksjoner for klimadata (ingen database eller env), så de kan testes alene.
// Se antakelsene øverst i climate.ts.

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export type ApiFn = <T>(userId: string, path: string, query?: Record<string, string>) => Promise<T>;

export const MEASURE_TYPES = ['min_temp', 'max_temp', 'temperature', 'min_hum', 'max_hum', 'humidity'] as const;
export const INITIAL_DAYS = 365;
export const OVERLAP_DAYS = 2;
export const MIN_SEASON_DAYS = 14;
export const SYNC_AFTER = '03:30';

export type ClimateDay = {
  date: string;
  tempMin: number | null;
  tempMax: number | null;
  tempAvg: number | null;
  humidityMin: number | null;
  humidityMax: number | null;
  humidityAvg: number | null;
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Dato (YYYY-MM-DD) for et unix-tidsstempel i en tidssone */
export const dateInZone = (unixSeconds: number, timezone: string) =>
  new Date(unixSeconds * 1000).toLocaleDateString('sv-SE', { timeZone: timezone });

/** Unix-tid (sekunder) for starten av en dato i en tidssone, også rundt sommertid */
export function startOfDayUnix(date: string, timezone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const offsetAt = (ms: number) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
  };
  const wall = Date.parse(`${date}T00:00:00Z`);
  let ms = wall - offsetAt(wall);
  ms = wall - offsetAt(ms); // andre runde: offset på selve tidspunktet
  return Math.floor(ms / 1000);
}

/** Forespørselen til getmeasure. module_id utelates for hovedstasjonen (moduleId === deviceId). */
export function measureQuery(deviceId: string, moduleId: string, beginUnix: number, endUnix: number): Record<string, string> {
  const q: Record<string, string> = { device_id: deviceId };
  if (moduleId !== deviceId) q.module_id = moduleId;
  return {
    ...q,
    scale: '1day',
    type: MEASURE_TYPES.join(','),
    date_begin: String(beginUnix),
    date_end: String(endUnix),
    optimize: 'false',
    real_time: 'false',
  };
}

/** Parser svaret fra getmeasure: body = { "<unix>": [min_temp, max_temp, temperature, min_hum, max_hum, humidity] } */
export function parseMeasure(res: unknown, timezone: string): ClimateDay[] {
  const body = (res as { body?: unknown } | null)?.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return [];
  const byDate = new Map<string, ClimateDay>();
  for (const [ts, values] of Object.entries(body)) {
    const unix = Number(ts);
    if (!Number.isFinite(unix) || !Array.isArray(values)) continue;
    const [tMin, tMax, tAvg, hMin, hMax, hAvg] = values.map(num);
    const hum = (n: number | null) => (n == null ? null : Math.round(n));
    const date = dateInZone(unix, timezone);
    // Samme dato to ganger: siste verdi vinner
    byDate.set(date, { date, tempMin: tMin, tempMax: tMax, tempAvg: tAvg, humidityMin: hum(hMin), humidityMax: hum(hMax), humidityAvg: hum(hAvg) });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Første dato som skal hentes: 365 dager bakover uten rader, ellers siste dato minus 2 dager */
export const fetchFromDate = (today: string, lastDate: string | null) =>
  lastDate ? addDays(lastDate, -OVERLAP_DAYS) : addDays(today, -INITIAL_DAYS);

/** Snitt av tempAvg per sesong (mai–september / oktober–april); null når sesongen har færre enn 14 dager med data */
export function seasonAverages(rows: { date: string; tempAvg: number | null }[]) {
  const acc = { summer: [] as number[], winter: [] as number[] };
  for (const r of rows) {
    if (r.tempAvg == null) continue;
    const month = Number(r.date.slice(5, 7));
    (month >= 5 && month <= 9 ? acc.summer : acc.winter).push(r.tempAvg);
  }
  const avg = (a: number[]) => (a.length >= MIN_SEASON_DAYS ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 10) / 10 : null);
  return { summer: avg(acc.summer), winter: avg(acc.winter) };
}

export type ClimateSummary = {
  /** Antall dager med måling i vinduet */
  days: number;
  tempAvg: number | null;
  tempMin: number | null;
  tempMax: number | null;
  humidityAvg: number | null;
  humidityMin: number | null;
  humidityMax: number | null;
};

/** «Målt siste 30 dager (Netatmo): 22,5–25,5 °C, snitt 23,6 °C; fuktighet 33–43 %, snitt 38 %», eller null uten målinger */
export function climateLine(c: ClimateSummary | null | undefined, days = 30) {
  if (!c) return null;
  const f = (n: number) => String(Number(n.toFixed(1))).replace('.', ',');
  const parts: string[] = [];
  if (c.tempAvg != null && c.tempMin != null && c.tempMax != null) parts.push(`${f(c.tempMin)}–${f(c.tempMax)} °C, snitt ${f(c.tempAvg)} °C`);
  if (c.humidityAvg != null && c.humidityMin != null && c.humidityMax != null) parts.push(`fuktighet ${c.humidityMin}–${c.humidityMax} %, snitt ${c.humidityAvg} %`);
  return parts.length ? `Målt siste ${days} dager (Netatmo): ${parts.join('; ')}` : null;
}
