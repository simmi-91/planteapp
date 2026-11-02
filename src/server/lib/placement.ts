// «Hvor kan den stå?»: prompt og skjema for Gemini. Ren modul (ingen db/env), testes i placement.test.ts.
import { z } from 'zod';
import { climateLine, type ClimateSummary } from './climateCore';

const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
export const FITS = ['god', 'ok', 'dårlig'] as const;
export type Fit = (typeof FITS)[number];

const FIT_ALIASES: Record<string, string> = { good: 'god', bra: 'god', middels: 'ok', bad: 'dårlig', poor: 'dårlig', darlig: 'dårlig' };

export const placementSchema = z.object({
  zones: z.array(
    z.object({
      ref: z.string().trim(),
      fit: z.preprocess((v) => {
        const s = typeof v === 'string' ? v.trim().toLowerCase() : v;
        return typeof s === 'string' ? (FIT_ALIASES[s] ?? s) : s;
      }, z.enum(FITS)),
      reason: z.string().trim().min(1).transform((s) => s.slice(0, 400)),
    }),
  ),
  note: z
    .string()
    .nullish()
    .transform((s) => s?.trim().slice(0, 600) || null),
});
export type PlacementReply = z.infer<typeof placementSchema>;

export type PlacementPlant = {
  name: string;
  commonName: string | null;
  latinName: string | null;
  lifespan: string | null;
  status: string;
  inGround: boolean;
  potDiameterCm: number | null;
};

export type PlacementZone = {
  id: string;
  name: string;
  description: string | null;
  locationName: string;
  isOutdoor: boolean;
  tempSummerAvg: string | null;
  tempWinterAvg: string | null;
  /** Målt klima siste 30 dager for stedet (Netatmo), utelatt uten målinger */
  climate?: ClimateSummary | null;
  lightLevel: string | null;
  windowDirection: string | null;
  distanceToWindowCm: number | null;
  luxSummer: number | null;
  luxWinter: number | null;
  humidity: string | null;
  isRainExposed: boolean;
  hasGrowLight: boolean;
  growLightHours: number | null;
  hasHeatMat: boolean;
  nearHeatSource: boolean;
};

/** Korte referanser (S1, S2 …) i stedet for UUID-er, så modellen ikke blander dem */
export const zoneRef = (i: number) => `S${i + 1}`;

function zoneLine(z: PlacementZone, i: number, currentId: string | null) {
  const parts = [
    `${z.locationName} › ${z.name}`,
    z.isOutdoor ? 'ute' : 'inne',
    z.tempSummerAvg && `snittemp sommer ${z.tempSummerAvg} °C`,
    z.tempWinterAvg && `vinter ${z.tempWinterAvg} °C`,
    climateLine(z.climate)?.replace(/^Målt/, 'målt'),
    z.lightLevel && `lys: ${z.lightLevel}`,
    z.windowDirection && `vindu mot ${z.windowDirection}`,
    z.distanceToWindowCm != null && `${z.distanceToWindowCm} cm fra vinduet`,
    z.luxSummer != null && `ca. ${z.luxSummer} lux sommer`,
    z.luxWinter != null && `ca. ${z.luxWinter} lux vinter`,
    z.humidity && `luftfuktighet ${z.humidity}`,
    z.isRainExposed && 'får regn',
    z.hasGrowLight && `vekstlys${z.growLightHours ? ` ${z.growLightHours} t/dag` : ''}`,
    z.hasHeatMat && 'varmematte',
    z.nearHeatSource && 'nær varmekilde',
    z.description && `beskrivelse: ${z.description.replace(/\s+/g, ' ').slice(0, 200)}`,
  ].filter(Boolean);
  return `- ${zoneRef(i)}${z.id === currentId ? ' (står her nå)' : ''}: ${parts.join(', ')}`;
}

export function placementPrompt({ plant, zones, currentZoneId, city, today }: { plant: PlacementPlant; zones: PlacementZone[]; currentZoneId: string | null; city: string | null; today: string }) {
  const month = MONTHS[Number(today.slice(5, 7)) - 1] ?? '';
  const art = [plant.commonName && plant.commonName !== plant.name ? plant.commonName : null, plant.latinName].filter(Boolean).join(', ');
  const plantLine = [
    `«${plant.name}»${art ? ` (${art})` : ''}`,
    plant.lifespan,
    plant.status === 'dvale' ? 'i dvale nå' : null,
    plant.inGround ? 'står i bakken' : plant.potDiameterCm ? `i potte, ${plant.potDiameterCm} cm` : 'i potte',
  ]
    .filter(Boolean)
    .join(', ');
  return `Du er en norsk planteekspert. Vurder hvor planten kan stå blant brukerens soner.
Brukeren bor i ${city || 'Norge'} (norsk klima). Dato i dag: ${today} (${month}).

Planten: ${plantLine}

Sonene:
${zones.map((z, i) => zoneLine(z, i, currentZoneId)).join('\n')}

Vurder hver sone for denne arten nå og resten av året: lys, temperatur (også frost ute), luftfuktighet, ute/inne og regn.
Felt som mangler er ukjente; gjett ikke for mye.

Svar KUN med JSON:
{
  "zones": [ { "ref": "S1", "fit": "god" | "ok" | "dårlig", "reason": "én kort setning på norsk om hvorfor" } ],
  "note": "1–2 korte setninger med generelle råd om plassering for arten, eller null"
}
Ta med alle sonene, best først. Bruk bare ref-ene over.`;
}

export type RankedZone = { zoneId: string; fit: Fit; reason: string };

/** Ref-er tilbake til sone-ID-er. Ukjente og doble ref-er fjernes; sortert god → ok → dårlig (ellers modellens rekkefølge). */
export function rankZones(reply: PlacementReply, zones: { id: string }[]): RankedZone[] {
  const seen = new Set<string>();
  const out: RankedZone[] = [];
  for (const z of reply.zones) {
    const i = Number(/^S(\d+)$/i.exec(z.ref)?.[1]) - 1;
    const zone = zones[i];
    if (!zone || seen.has(zone.id)) continue;
    seen.add(zone.id);
    out.push({ zoneId: zone.id, fit: z.fit, reason: z.reason });
  }
  return out.sort((a, b) => FITS.indexOf(a.fit) - FITS.indexOf(b.fit));
}
