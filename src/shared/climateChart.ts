// Skalering og tekst for klimakortet (ren logikk, delt mellom klient og tester).

export type ChartDay = {
  date: string;
  tempMin: number | null;
  tempMax: number | null;
  tempAvg: number | null;
  humidityAvg: number | null;
};

export type TempScale = { lo: number; hi: number };

/** Temperaturskala som rommer alle min/maks-verdier, avrundet ut til hele grader med minst 4 graders spenn */
export function tempScale(days: ChartDay[]): TempScale | null {
  const vals = days.flatMap((d) => [d.tempMin, d.tempMax, d.tempAvg]).filter((v): v is number => v != null);
  if (!vals.length) return null;
  let lo = Math.floor(Math.min(...vals));
  let hi = Math.ceil(Math.max(...vals));
  if (hi - lo < 4) {
    const pad = Math.ceil((4 - (hi - lo)) / 2);
    lo -= pad;
    hi += pad;
  }
  return { lo, hi };
}

/** Verdi til y-koordinat (0 = øverst) i en høyde. Klemmes til området. */
export function yFor(value: number, scale: TempScale, height: number) {
  const t = (value - scale.lo) / (scale.hi - scale.lo);
  return height - Math.min(1, Math.max(0, t)) * height;
}

/** x-koordinat for dag i av n (første dag til venstre, siste til høyre) */
export const xFor = (i: number, n: number, width: number) => (n <= 1 ? width / 2 : (i / (n - 1)) * width);

/** SVG-path for en linje; hopper over dager uten verdi (nytt M etter hull) */
export function linePath(values: (number | null)[], x: (i: number) => number, y: (v: number) => number) {
  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (v == null) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    pen = true;
  });
  return d;
}

/** SVG-path for båndet mellom min og maks; ett lukket felt per sammenhengende strekk av dager med begge verdier */
export function bandPath(days: ChartDay[], x: (i: number) => number, y: (v: number) => number) {
  const parts: string[] = [];
  let run: number[] = [];
  const flush = () => {
    if (run.length) {
      const top = run.map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(days[i].tempMax!).toFixed(1)}`).join('');
      const bottom = [...run].reverse().map((i) => `L${x(i).toFixed(1)} ${y(days[i].tempMin!).toFixed(1)}`).join('');
      parts.push(`${top}${bottom}Z`);
    }
    run = [];
  };
  days.forEach((d, i) => {
    if (d.tempMin != null && d.tempMax != null) run.push(i);
    else flush();
  });
  flush();
  return parts.join('');
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const dec = (n: number) => String(Math.round(n * 10) / 10).replace('-', '−').replace('.', ',');
const whole = (n: number) => String(Math.round(n)).replace('-', '−');

/** «22–25 °C, snitt 23,6 · fuktighet 38 %». Null når det ikke finnes temperaturer. */
export function climateSummary(days: ChartDay[]): string | null {
  const lows = days.map((d) => d.tempMin).filter((v): v is number => v != null);
  const highs = days.map((d) => d.tempMax).filter((v): v is number => v != null);
  const avgs = days.map((d) => d.tempAvg).filter((v): v is number => v != null);
  const hums = days.map((d) => d.humidityAvg).filter((v): v is number => v != null);
  if (!lows.length && !highs.length && !avgs.length) return null;
  const lo = Math.min(...(lows.length ? lows : avgs));
  const hi = Math.max(...(highs.length ? highs : avgs));
  let text = `${whole(lo)}–${whole(hi)} °C`;
  if (avgs.length) text += `, snitt ${dec(mean(avgs))}`;
  return hums.length ? `${text} · fuktighet ${Math.round(mean(hums))} %` : text;
}
