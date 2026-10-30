// Lysmåler: ren utregning fra kamerabilde til lyskategori og grovt lux-anslag.
// Brukes av LightMeter og testes i light.test.ts. Ikke presise tall.

export const LIGHT_LEVELS = ['mørkt', 'skygge', 'indirekte', 'sol'] as const;
export type LightLevel = (typeof LIGHT_LEVELS)[number];

/** Grensene mellom kategoriene i lux, med ytterpunktene for skalaen: mørkt < 500 ≤ skygge < 2 500 ≤ indirekte < 10 000 ≤ sol */
export const LUX_EDGES = [50, 500, 2_500, 10_000, 50_000] as const;

// Rec. 709-vekter
const WR = 0.2126;
const WG = 0.7152;
const WB = 0.0722;

/** sRGB-verdi (0–255) til lineært lys (0–1) */
const LINEAR = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/**
 * Gjennomsnittlig lysstyrke i RGBA-data (fra canvas). `luma` er på de gamma-kodede verdiene (0–1),
 * `linear` er relativ luminans (0–1). `clipped` er andelen nesten hvite piksler.
 */
export function frameStats(data: ArrayLike<number>) {
  let luma = 0;
  let linear = 0;
  let clipped = 0;
  const n = Math.floor(data.length / 4);
  if (n === 0) return { luma: 0, linear: 0, clipped: 0 };
  for (let i = 0; i < n * 4; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    luma += WR * r + WG * g + WB * b;
    linear += WR * LINEAR[r] + WG * LINEAR[g] + WB * LINEAR[b];
    if (r > 250 && g > 250 && b > 250) clipped++;
  }
  return { luma: luma / 255 / n, linear: linear / n, clipped: clipped / n };
}

/** Kalibreringskonstanten for reflektert lysmåling (ISO 2720) */
const K = 12.5;
/** Typisk blender på et mobilkamera; den oppgis ikke av nettleseren */
export const PHONE_APERTURE = 1.8;

/**
 * Lux fra låst eksponering: luminansen kameraet ser (cd/m²) ganget med π, som om lyset kommer
 * jevnt fra den retningen kameraet peker. `exposureTimeS` i sekunder.
 */
export function luxFromExposure({ linear, exposureTimeS, iso, aperture = PHONE_APERTURE }: { linear: number; exposureTimeS: number; iso: number; aperture?: number }) {
  if (!(exposureTimeS > 0) || !(iso > 0)) return null;
  // Middelgrå (18 %) svarer til luminansen K·N²/(t·S)
  const luminance = ((K * aperture * aperture) / (exposureTimeS * iso)) * (Math.max(linear, 0.001) / 0.18);
  return Math.PI * luminance;
}

/** Bare lysstyrken i bildet (automatisk eksponering): kartlegger luma på en logaritmisk lux-skala. Svært grovt. */
const LUMA_EDGES = [0, 0.15, 0.35, 0.6, 1] as const;
export function luxFromLuma(luma: number) {
  const y = Math.min(Math.max(luma, 0), 1);
  let i = 0;
  while (i < LUMA_EDGES.length - 2 && y > LUMA_EDGES[i + 1]) i++;
  const t = (y - LUMA_EDGES[i]) / (LUMA_EDGES[i + 1] - LUMA_EDGES[i]);
  return Math.exp(Math.log(LUX_EDGES[i]) + t * (Math.log(LUX_EDGES[i + 1]) - Math.log(LUX_EDGES[i])));
}

export function lightCategory(lux: number): LightLevel {
  if (lux < LUX_EDGES[1]) return 'mørkt';
  if (lux < LUX_EDGES[2]) return 'skygge';
  if (lux < LUX_EDGES[3]) return 'indirekte';
  return 'sol';
}

/** Posisjon på skalaen (0–1, logaritmisk), der hver kategori får en fjerdedel */
export function scalePosition(lux: number) {
  const v = Math.min(Math.max(lux, LUX_EDGES[0]), LUX_EDGES[4]);
  let i = 0;
  while (i < 3 && v >= LUX_EDGES[i + 1]) i++;
  const t = (Math.log(v) - Math.log(LUX_EDGES[i])) / (Math.log(LUX_EDGES[i + 1]) - Math.log(LUX_EDGES[i]));
  return (i + t) / 4;
}

/** To gjeldende sifre: 1 234 → 1 200. Ikke late som tallet er presist. */
export function roundLux(lux: number) {
  if (!(lux > 0)) return 0;
  const p = 10 ** Math.max(Math.floor(Math.log10(lux)) - 1, 0);
  return Math.round(lux / p) * p;
}

/** April–september er sommer, ellers vinter */
export const seasonField = (month: number) => (month >= 4 && month <= 9 ? 'luxSummer' : 'luxWinter') as 'luxSummer' | 'luxWinter';

/** Typisk lux for en sesong: medianen av målingene fra den sesongen (april–september er sommer) */
export function typicalLux(readings: { lux: number; measuredAt: string }[], field: 'luxSummer' | 'luxWinter') {
  const lux = readings
    .filter((r) => seasonField(new Date(r.measuredAt).getUTCMonth() + 1) === field)
    .map((r) => r.lux)
    .sort((a, b) => a - b);
  if (!lux.length) return null;
  const mid = lux.length >> 1;
  const median = lux.length % 2 ? lux[mid] : (lux[mid - 1] + lux[mid]) / 2;
  return { lux: roundLux(median), count: lux.length };
}

/** Skydekke i prosent som tekst */
export function cloudText(cover: number | null | undefined) {
  if (cover == null) return null;
  if (cover < 12) return 'klart';
  if (cover < 37) return 'lettskyet';
  if (cover < 62) return 'delvis skyet';
  if (cover < 87) return 'skyet';
  return 'overskyet';
}
