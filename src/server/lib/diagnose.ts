import { z } from 'zod';
import { climateLine, type ClimateSummary } from './climateCore';
import type { GeminiContent } from './gemini';

// Diagnose med chat: svarformat, prompt og validering av samtalen.
// Rene funksjoner (ingen database), så de kan testes. Rutene ligger i routes/diagnose.ts.

export const SEVERITIES = ['mild', 'moderat', 'alvorlig'] as const;
type Severity = (typeof SEVERITIES)[number];

const optStr = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((s) => s || undefined);

/**
 * Gemini-svaret. Samme felt som v1 (GeminiDiagnoseResponse), så lagrede diagnoser vises likt.
 * Modellen kan utelate felt for friske planter; `diagnosis` fylles inn så notatet alltid kan vises.
 */
export const diagnosisSchema = z
  .object({
    plantGuess: optStr(160),
    healthy: z.boolean(),
    summary: optStr(2000),
    diagnosis: optStr(200),
    cause: optStr(2000),
    treatment: z
      .union([z.array(z.string().trim().max(1000)), z.string().trim().max(2000)])
      .nullish()
      .transform((t) => (Array.isArray(t) ? t : t ? [t] : []).filter(Boolean).slice(0, 12)),
    prevention: optStr(2000),
    severity: z
      .string()
      .trim()
      .toLowerCase()
      .nullish()
      // Ukjente verdier ignoreres i stedet for å forkaste hele svaret
      .transform((s) => {
        const v = s === 'lav' ? 'mild' : s === 'høy' ? 'alvorlig' : s;
        return (SEVERITIES as readonly string[]).includes(v ?? '') ? (v as Severity) : undefined;
      }),
  })
  .transform((d) => ({
    ...d,
    diagnosis: d.diagnosis ?? (d.healthy ? 'Frisk' : 'Uklart problem'),
    // Alvorlighet gir bare mening når planten er syk
    severity: d.healthy ? undefined : d.severity,
  }));

export type DiagnosisResult = z.output<typeof diagnosisSchema>;

/** Det som lagres i events.note (JSON). `chatSummary` og `description` er nye i v2; resten som v1. */
export type DiagnosisNote = DiagnosisResult & { description?: string; chatSummary?: string };

// ── Plantens forhold og logg ────────────────────────────────────────

export type DiagnoseContext = {
  today: string;
  city: string | null;
  plant: {
    name: string;
    commonName: string | null;
    latinName: string | null;
    lifespan: 'staude' | 'ettårig' | null;
    status: 'aktiv' | 'dvale';
    inGround: boolean;
    soil: string | null;
    notes: string | null;
    potDiameterCm: number | null;
    potMaterial: string | null;
    hasDrainage: boolean | null;
  };
  location: { name: string; isOutdoor: boolean; tempSummerAvg: string | null; tempWinterAvg: string | null } | null;
  /** Målt klima siste 30 dager for stedet (Netatmo), utelatt uten målinger */
  climate?: ClimateSummary | null;
  zone: {
    name: string;
    description: string | null;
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
  } | null;
  pot: { name: string; sizeLiters: string | null; diameterCm: number | null; material: string | null; hasDrainage: boolean | null } | null;
  schedules: { taskType: string; customLabel: string; intervalDays: number | null; enabled: boolean }[];
  /** Siste ukers logg, nyeste først */
  log: {
    occurredOn: string;
    kind: 'stell' | 'milepæl';
    type: string;
    outcome: 'utført' | 'hoppet-over';
    note: string | null;
    fertilizer: { name: string; type: string; npk: string | null } | null;
  }[];
  /** Tidligere diagnoser (også eldre enn loggperioden) */
  diagnoses: { occurredOn: string; note: string | null }[];
};

const SEASON = ['vinter', 'vinter', 'vår', 'vår', 'vår', 'sommer', 'sommer', 'sommer', 'høst', 'høst', 'høst', 'vinter'];
export const seasonFor = (date: string) => SEASON[Number(date.slice(5, 7)) - 1];

const yesNo = (b: boolean | null | undefined) => (b == null ? null : b ? 'ja' : 'nei');
const join = (parts: (string | number | null | undefined | false)[], sep = ', ') => parts.filter(Boolean).join(sep);
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Kort tekst om en tidligere diagnose (notatet er JSON fra v1 eller v2) */
export function diagnosisLine(note: string | null) {
  if (!note) return 'uten notat';
  try {
    const d = JSON.parse(note) as Partial<DiagnosisNote>;
    if (d && typeof d === 'object') {
      return clip(join([d.healthy ? 'frisk' : d.diagnosis, d.severity && `(${d.severity})`, d.cause && `årsak: ${d.cause}`], ' '), 300);
    }
  } catch {
    /* vanlig tekst */
  }
  return clip(note.replace(/\s+/g, ' '), 300);
}

/** Plantens data som tekst til prompten */
export function buildPlantContext(ctx: DiagnoseContext) {
  const { plant: p, zone: z, location: l, pot } = ctx;
  const lines: string[] = [];
  lines.push(`- Navn: ${join([p.name, p.commonName && p.commonName !== p.name && p.commonName, p.latinName && `(${p.latinName})`], ' ')}`);
  lines.push(`- Type: ${join([p.lifespan, p.status === 'dvale' ? 'i dvale / vinterhvile' : 'aktiv / i vekst'])}`);
  if (l) {
    const temp = join([l.tempSummerAvg && `~${Number(l.tempSummerAvg)} °C sommer`, l.tempWinterAvg && `~${Number(l.tempWinterAvg)} °C vinter`]);
    lines.push(`- Sted: ${l.name} (${l.isOutdoor ? 'ute' : 'inne'})${temp ? `, ${temp}` : ''}`);
    const measured = climateLine(ctx.climate);
    if (measured) lines.push(`- ${measured}`);
  } else {
    lines.push('- Sted: ikke registrert');
  }
  if (z) {
    lines.push(`- Sone: ${z.name}${z.description ? ` – ${z.description}` : ''}`);
    const light = join([
      z.lightLevel,
      z.windowDirection && `${z.windowDirection}-vindu`,
      z.distanceToWindowCm != null && `${z.distanceToWindowCm} cm fra vinduet`,
      z.luxSummer && `~${z.luxSummer} lux sommer`,
      z.luxWinter && `~${z.luxWinter} lux vinter`,
      z.hasGrowLight && `vekstlys${z.growLightHours ? ` ${z.growLightHours} t/dag` : ''}`,
    ]);
    if (light) lines.push(`- Lys: ${light}`);
    if (z.humidity) lines.push(`- Luftfuktighet: ${z.humidity}`);
    lines.push(`- Regnutsatt: ${yesNo(z.isRainExposed)}`);
    const heat = join([z.hasHeatMat && 'varmematte', z.nearHeatSource && 'nær varmekilde (ovn/peis)']);
    if (heat) lines.push(`- Varme: ${heat}`);
  }
  let potText: string;
  if (p.inGround) potText = 'i bakken';
  else if (pot) potText = join([`delt potte «${pot.name}»`, pot.sizeLiters && `${Number(pot.sizeLiters)} L`, pot.diameterCm && `Ø${pot.diameterCm} cm`, pot.material, pot.hasDrainage != null && `drenering: ${yesNo(pot.hasDrainage)}`]);
  else potText = join([p.potDiameterCm && `Ø${p.potDiameterCm} cm`, p.potMaterial, p.hasDrainage != null && `drenering: ${yesNo(p.hasDrainage)}`]) || 'ukjent';
  lines.push(`- Potte: ${potText}`);
  if (p.soil) lines.push(`- Jord: ${p.soil}`);
  const plan = ctx.schedules
    .filter((s) => s.enabled && s.intervalDays)
    .map((s) => `${(s.taskType === 'egen' && s.customLabel) || s.taskType} hver ${s.intervalDays}. dag`);
  if (plan.length) lines.push(`- Pleieplan: ${plan.join(', ')}`);
  if (p.notes) lines.push(`- Plantens notater: ${clip(p.notes.replace(/\s+/g, ' '), 800)}`);

  const log = ctx.log.map((e) => {
    const what =
      e.kind === 'milepæl'
        ? `milepæl: ${e.type}`
        : join([e.type, e.outcome === 'hoppet-over' && 'hoppet over', e.fertilizer && join([e.fertilizer.name, e.fertilizer.type, e.fertilizer.npk && `NPK ${e.fertilizer.npk}`])], ' – ');
    const note = e.note && !e.note.trimStart().startsWith('{') ? ` («${clip(e.note.replace(/\s+/g, ' '), 200)}»)` : '';
    return `  - ${e.occurredOn}: ${what}${note}`;
  });
  const logPart = log.length ? `Logg siste 6 uker (nyeste først):\n${log.join('\n')}` : 'Logg siste 6 uker: ingenting registrert.';
  const diagPart = ctx.diagnoses.length
    ? `\nTidligere diagnoser:\n${ctx.diagnoses.map((d) => `  - ${d.occurredOn}: ${diagnosisLine(d.note)}`).join('\n')}`
    : '';

  return `Dato i dag: ${ctx.today} (${seasonFor(ctx.today)})${ctx.city ? `\nBy: ${ctx.city}` : ''}

Registrert om planten:
${lines.join('\n')}

${logPart}${diagPart}`;
}

const SOURCES = 'Basér svarene på faktabasert kunnskap fra anerkjente hagebrukskilder som RHS (Royal Horticultural Society), The Spruce og lignende.';

export const DIAGNOSE_SYSTEM = `Du er en norsk planteekspert som hjelper med å finne ut hva som feiler en plante. ${SOURCES} Svar alltid på norsk bokmål.`;

/** Første melding: plantens data, brukerens beskrivelse og formatet svaret skal ha (bildene legges ved) */
export function buildDiagnosePrompt(ctx: DiagnoseContext, description: string, imageCount: number) {
  const desc = description.trim();
  return `${buildPlantContext(ctx)}

${imageCount === 1 ? 'Bildet' : `De ${imageCount} bildene`} viser planten nå.${desc ? `\nBrukerens beskrivelse: ${desc}` : ''}

Vurder plantens helse ut fra bildene, beskrivelsen og dataene over. Bruk loggen aktivt: den kan avsløre overvanning eller tørke, for mye eller for lite gjødsel, eller at et tidligere problem kommer tilbake. Lysforhold, luftfuktighet og sesong kan forklare f.eks. strekking, brune bladkanter, soppvekst eller naturlig bladfall. Planten kan være frisk – si det i så fall. Ikke finn på problemer du ikke ser tegn til.

Svar KUN med JSON:
{
  "plantGuess": "<norsk navn på planten slik du ser den>",
  "healthy": <true eller false>,
  "summary": "<1–3 setninger: helhetsvurdering, og hvorfor>",
  "diagnosis": "<kort navn på problemet, f.eks. «Overvanning», «Spinnmidd», «Nitrogenmangel». Utelates hvis frisk>",
  "cause": "<kort forklaring på årsaken, gjerne med henvisning til loggen eller plasseringen>",
  "treatment": ["<konkret steg 1>", "<steg 2>", "…"],
  "prevention": "<konkrete råd for å unngå det fremover>",
  "severity": "<mild, moderat eller alvorlig. Utelates hvis frisk>"
}`;
}

// ── Chat ────────────────────────────────────────────────────────────

export const MAX_MESSAGES = 30;
const MAX_MESSAGE = 2000;
const MAX_TOTAL = 30_000;

export const chatMessageSchema = z.object({ role: z.enum(['user', 'model']), text: z.string().trim().min(1).max(MAX_MESSAGE * 3) });
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/**
 * Samtalen klienten sender: veksler mellom bruker og AI, starter og slutter med brukeren.
 * Brukerens meldinger er maks 2000 tegn; AI-svar kan være lengre (de kommer fra oss).
 */
export const chatHistorySchema = z
  .array(chatMessageSchema)
  .min(1)
  .max(MAX_MESSAGES)
  .superRefine((list, c) => {
    list.forEach((m, i) => {
      if (m.role !== (i % 2 === 0 ? 'user' : 'model')) c.addIssue({ code: 'custom', message: 'Meldingene må veksle mellom bruker og AI' });
      if (m.role === 'user' && m.text.length > MAX_MESSAGE) c.addIssue({ code: 'custom', message: `Meldingen er for lang (maks ${MAX_MESSAGE} tegn)` });
    });
    if (list.length % 2 === 0) c.addIssue({ code: 'custom', message: 'Siste melding må være fra brukeren' });
    if (list.reduce((n, m) => n + m.text.length, 0) > MAX_TOTAL) c.addIssue({ code: 'custom', message: 'Samtalen er for lang' });
  });

/** Diagnosen som lesbar tekst (AI-ens «svar» i samtalen) */
export function diagnosisText(d: DiagnosisResult) {
  return join(
    [
      d.healthy ? 'Vurdering: planten ser frisk ut.' : `Diagnose: ${d.diagnosis}${d.severity ? ` (${d.severity})` : ''}.`,
      d.summary,
      d.cause && `Årsak: ${d.cause}`,
      d.treatment.length > 0 && `Behandling:\n${d.treatment.map((t) => `- ${t}`).join('\n')}`,
      d.prevention && `Forebygging: ${d.prevention}`,
    ],
    '\n',
  );
}

export const CHAT_SYSTEM = `${DIAGNOSE_SYSTEM}
Du har allerede stilt en diagnose på planten, og brukeren stiller oppfølgingsspørsmål. Du kjenner plantens forhold og logg fra første melding. Svar kort og konkret (vanligvis under 120 ord), i vanlig tekst uten markdown (ingen ** eller #). Bruk gjerne korte lister med «- ». Spør om det du trenger å vite hvis noe er uklart. Hvis spørsmålet ikke handler om planter eller hagearbeid, si vennlig at du bare kan hjelpe med planten.`;

/**
 * Hele samtalen til Gemini: første melding med bilder og plantedata, diagnosen som AI-ens svar,
 * og deretter chatten. Bildene sendes med hvis de fortsatt ligger på serveren.
 */
export function buildChatContents(
  ctx: DiagnoseContext,
  description: string,
  images: GeminiContent['parts'],
  result: DiagnosisResult,
  history: ChatMessage[],
): GeminiContent[] {
  const intro = `${buildPlantContext(ctx)}

${images.length ? 'Bildene viser planten.' : 'Bildene er ikke lenger tilgjengelige.'}${description.trim() ? `\nBrukerens beskrivelse: ${description.trim()}` : ''}

Still en diagnose.`;
  return [
    { role: 'user', parts: [...images, { text: intro }] },
    { role: 'model', parts: [{ text: diagnosisText(result) }] },
    ...history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
  ];
}

/** Ber om et kort sammendrag av chatten til loggen */
export function buildSummaryContents(result: DiagnosisResult, history: ChatMessage[]): GeminiContent[] {
  const chat = history.map((m) => `${m.role === 'user' ? 'Bruker' : 'AI'}: ${m.text}`).join('\n\n');
  return [
    {
      role: 'user',
      parts: [
        {
          text: `Diagnose: ${diagnosisText(result)}

Oppfølgingssamtale:
${chat}

Skriv et sammendrag av samtalen på 1–3 setninger til plantens logg: hva brukeren spurte om, og de viktigste rådene. Bare teksten, uten innledning og uten markdown.`,
        },
      ],
    },
  ];
}

/** Fjerner markdown-utheving som modellen av og til bruker likevel */
export const plainText = (s: string) =>
  s
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^#+\s*/gm, '')
    .replace(/^\s*\*\s+/gm, '- ')
    .trim();
