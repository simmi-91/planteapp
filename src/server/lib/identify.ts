// Gjenkjenning av plante og frøpose: prompter og skjema for Gemini-svaret.
// Ren modul (ingen db/env), så skjemaene kan testes med lagrede svar.
import { z } from 'zod';

const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];

// Modellen svarer av og til med stor forbokstav eller engelsk; godta det vanligste
const lower = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : v);
const LIFESPAN_ALIASES: Record<string, string> = { flerårig: 'staude', perennial: 'staude', annual: 'ettårig', toårig: 'ettårig', biennial: 'ettårig' };
const CONFIDENCE_ALIASES: Record<string, string> = { hoy: 'høy', high: 'høy', medium: 'middels', middels: 'middels', low: 'lav' };

const lifespan = z.preprocess((v) => {
  const s = lower(v);
  return typeof s === 'string' ? (LIFESPAN_ALIASES[s] ?? s) : s;
}, z.enum(['staude', 'ettårig']).nullable().catch(null));

const confidence = z.preprocess((v) => {
  const s = lower(v);
  return typeof s === 'string' ? (CONFIDENCE_ALIASES[s] ?? s) : s;
}, z.enum(['høy', 'middels', 'lav']).catch('lav'));

/** Tom tekst og manglende felt blir null */
const optText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() || null : v ?? null),
    z.string().transform((s) => s.slice(0, max)).nullable(),
  );
const name = z.string().trim().min(1).transform((s) => s.slice(0, 160));

export const plantIdSchema = z.object({
  isPlant: z.boolean(),
  name: optText(160),
  latinName: optText(160),
  lifespan,
  confidence,
  notes: optText(2000),
  alternatives: z
    .array(z.object({ name, latinName: optText(160), lifespan, why: optText(300) }))
    .nullish()
    .transform((a) => (a ?? []).slice(0, 3)),
});
export type PlantId = z.infer<typeof plantIdSchema>;

export const seedPacketSchema = z.object({
  isSeedPacket: z.boolean(),
  name: optText(160),
  variety: optText(160),
  latinName: optText(160),
  lifespan,
  confidence,
  sowingInfo: z
    .object({
      sowing: optText(400),
      indoorStart: optText(400),
      transplanting: optText(400),
      spacing: optText(200),
      daysToMaturity: optText(200),
    })
    .nullish()
    .transform((s) => s ?? { sowing: null, indoorStart: null, transplanting: null, spacing: null, daysToMaturity: null }),
  notes: optText(2000),
});
export type SeedPacket = z.infer<typeof seedPacketSchema>;

export type PromptContext = { city: string | null; today: string };

function where({ city, today }: PromptContext) {
  const month = MONTHS[Number(today.slice(5, 7)) - 1] ?? '';
  return `Brukeren bor i ${city || 'Norge'} (norsk klima). Dato i dag: ${today} (${month}).`;
}

export function plantIdPrompt(ctx: PromptContext) {
  return `Du er en norsk planteekspert. Identifiser planten på bildet.
${where(ctx)}

Svar KUN med JSON på denne formen:
{
  "isPlant": true eller false (false hvis bildet ikke viser en plante),
  "name": "vanlig norsk navn på beste treff",
  "latinName": "latinsk navn (slekt og art, ev. sort)",
  "lifespan": "staude" eller "ettårig" (staude = flerårig, også stueplanter, busker og trær; ettårig = dyrkes én sesong i Norge),
  "confidence": "høy", "middels" eller "lav",
  "notes": "2–4 korte setninger på norsk: hva som kjennetegner arten, og typisk stell (lys, vann, jord) tilpasset brukerens klima og årstiden nå",
  "alternatives": [ { "name": "norsk navn", "latinName": "latinsk navn", "lifespan": "staude" eller "ettårig", "why": "kort: hvorfor den kan forveksles" } ]
}

Gi 2–3 alternativer (andre arter den kan være). Vær ærlig om sikkerheten: bruk "lav" hvis bildet er uklart, viser lite av planten eller arten er vanskelig å skille fra andre.
Hvis isPlant er false: sett name, latinName og notes til null og alternatives til [].`;
}

export function seedPacketPrompt(ctx: PromptContext) {
  return `Du er en norsk hageekspert. Bildet viser en frøpose. Les teksten på posen og hent ut informasjonen.
${where(ctx)}

Svar KUN med JSON på denne formen:
{
  "isSeedPacket": true eller false (false hvis bildet ikke viser en frøpose eller teksten ikke kan leses),
  "name": "vanlig norsk navn på planten, uten sortsnavn (f.eks. \\"Tomat\\")",
  "variety": "sortsnavnet slik det står på posen (f.eks. \\"Gardener's Delight\\"), eller null",
  "latinName": "latinsk navn fra posen, ellers ditt beste forslag",
  "lifespan": "staude" eller "ettårig" (slik den dyrkes i Norge),
  "confidence": "høy", "middels" eller "lav" (hvor sikkert du leste posen),
  "sowingInfo": {
    "sowing": "når og hvordan så (dybde, direkte ute eller inne)",
    "indoorStart": "forkultivering: når og temperatur, eller null hvis den sås direkte",
    "transplanting": "når den kan plantes ut i brukerens klima (etter siste frost osv.)",
    "spacing": "avstand mellom planter og rader",
    "daysToMaturity": "tid til blomstring eller høsting"
  },
  "notes": "1–3 korte setninger med annen nyttig info fra posen eller om stell"
}

Bruk det som står på posen først. Mangler noe, fyll inn vanlig praksis for norsk klima og skriv det kort. Tilpass tidspunktene til brukerens by. Alt på norsk bokmål.
Hvis isSeedPacket er false: sett name, variety og latinName til null.`;
}
