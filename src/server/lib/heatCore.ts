// Hetebølge per sted fra målte døgnsnitt (Netatmo). Ren logikk uten db, testes i heatCore.test.ts.
// Sammenlignes med stedets eget normalnivå, så rom som alltid er varme (det tar læringen seg av)
// ikke telles to ganger. Gjelder bare vanning.

export const HEAT = {
  /** Snittet av de siste hele dagene (ikke i dag, den er ufullstendig) */
  recentDays: 3,
  /** Normalnivå: medianen av dagene før de siste */
  normalDays: 60,
  minRecentDays: 2,
  minNormalDays: 30,
  /** °C over normalt */
  warmDelta: 3,
  hotDelta: 5,
  /** Under dette er det ikke hete, uansett avvik (f.eks. fra 19 til 23 °C om vinteren) */
  minIndoor: 25,
  minOutdoor: 20,
  /** Vanningsintervallet ganges med dette */
  warmFactor: 0.8,
  hotFactor: 0.65,
} as const;

export type HeatLevel = 'varmt' | 'hetebølge';
export type HeatInfo = { level: HeatLevel; recent: number; normal: number; delta: number; factor: number };

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const round1 = (n: number) => Math.round(n * 10) / 10;

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Varmere enn vanlig eller hetebølge for ett sted, eller null. `days` er døgnsnitt (tempAvg) per dato. */
export function heatLevel(days: { date: string; tempAvg: number | null }[], today: string, isOutdoor: boolean): HeatInfo | null {
  const recentFrom = shift(today, -HEAT.recentDays);
  const normalFrom = shift(today, -(HEAT.recentDays + HEAT.normalDays));
  const recent: number[] = [];
  const normal: number[] = [];
  for (const d of days) {
    if (d.tempAvg == null || d.date >= today) continue;
    if (d.date >= recentFrom) recent.push(d.tempAvg);
    else if (d.date >= normalFrom) normal.push(d.tempAvg);
  }
  if (recent.length < HEAT.minRecentDays || normal.length < HEAT.minNormalDays) return null;

  const r = round1(recent.reduce((a, b) => a + b, 0) / recent.length);
  const n = round1(median(normal));
  const delta = round1(r - n);
  if (r < (isOutdoor ? HEAT.minOutdoor : HEAT.minIndoor)) return null;
  if (delta >= HEAT.hotDelta) return { level: 'hetebølge', recent: r, normal: n, delta, factor: HEAT.hotFactor };
  if (delta >= HEAT.warmDelta) return { level: 'varmt', recent: r, normal: n, delta, factor: HEAT.warmFactor };
  return null;
}

const nb1 = (n: number) => n.toLocaleString('nb-NO', { maximumFractionDigits: 1 });
const names = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} og ${xs.at(-1)}`);

/** Én linje til morgenvarselet, eller null */
export function heatLine(places: { name: string; level: HeatLevel; recent: number }[]) {
  const hot = places.filter((p) => p.level === 'hetebølge');
  const warm = places.filter((p) => p.level === 'varmt');
  const parts: string[] = [];
  if (hot.length) parts.push(`Hetebølge i ${names(hot.map((p) => `${p.name} (${nb1(p.recent)} °C)`))}`);
  if (warm.length) parts.push(`varmere enn vanlig i ${names(warm.map((p) => p.name))}`);
  if (!parts.length) return null;
  const text = `${parts.join(', ')}: vanning oftere`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
