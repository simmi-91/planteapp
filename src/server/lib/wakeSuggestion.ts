// Forslag til vekk-opp-dato: årsplanen → Gemini → fast regel. Ren modul (ingen db/env), testes i wakeSuggestion.test.ts.
import { z } from 'zod';
import { climateLine, type ClimateSummary } from './climateCore';

const WAKE_KEYWORDS = ['vekk', 'våkn'];

/**
 * Forslag til vekk-opp-dato fra AI-planens årsplan (som v1): den 1. i måneden der en oppføring
 * nevner å vekke planten, neste gang den måneden kommer. Brukeren bekrefter eller endrer datoen.
 */
export function suggestWakeUp(aiPlan: unknown, today: string) {
  const plan = (aiPlan as { annualPlan?: { month?: unknown; action?: unknown }[] } | null)?.annualPlan;
  if (!Array.isArray(plan)) return null;
  const entry = plan.find(
    (e) => typeof e.action === 'string' && typeof e.month === 'number' && WAKE_KEYWORDS.some((k) => (e.action as string).toLowerCase().includes(k)),
  );
  if (!entry) return null;
  const month = String(entry.month).padStart(2, '0');
  const year = Number(today.slice(0, 4));
  const date = `${year}-${month}-01`;
  return date > today ? date : `${year + 1}-${month}-01`;
}

export type WakeSource = 'årsplan' | 'ai' | 'regel';
export type WakeSuggestion = { date: string; reason: string; signs: string | null; source: WakeSource };

const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const MAX_MONTHS_AHEAD = 14;

export const wakeSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(1).transform((s) => s.slice(0, 400)),
  signs: z
    .string()
    .nullish()
    .transform((s) => s?.trim().slice(0, 300) || null),
  confidence: z
    .preprocess((v) => (typeof v === 'string' ? v.trim().toLowerCase() : v), z.enum(['høy', 'middels', 'lav', 'high', 'medium', 'low']))
    .nullish()
    .catch(null),
});
export type WakeReply = z.infer<typeof wakeSchema>;

const addMonths = (date: string, months: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};

/** Datoen må finnes i kalenderen, ligge etter i dag og høyst 14 måneder fram */
export function validWakeDate(date: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  if (new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date) return false;
  return date > today && date <= addMonths(today, MAX_MONTHS_AHEAD);
}

/** Neste forekomst av måned/dag (alltid etter i dag) */
export function nextOccurrence(month: number, day: number, today: string) {
  const year = Number(today.slice(0, 4));
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}` > today ? `${year}-${mm}-${dd}` : `${year + 1}-${mm}-${dd}`;
}

const BULB_RE = /narcissus|tulipa|påskelilje|tulipan|krokus|crocus|hyasint|hyacinth|galanthus|snøklokke|scilla|blåstjerne|muscari|perleblomst/i;
export const isSpringBulb = (p: { name: string; commonName?: string | null; latinName?: string | null }) =>
  BULB_RE.test([p.name, p.commonName, p.latinName].filter(Boolean).join(' '));

/** Fast regel: vårløk ute 1. mars, ellers ute 1. april og inne 1. mars */
export function ruleSuggestion(p: { name: string; commonName?: string | null; latinName?: string | null; outdoor: boolean }, today: string): WakeSuggestion {
  const bulb = p.outdoor && isSpringBulb(p);
  const [month, reason] = bulb
    ? [3, 'Vårløk og knoller ute begynner vanligvis å vokse tidlig på våren.']
    : p.outdoor
      ? [4, 'Ute er det som regel frostfritt og lunere fra begynnelsen av april.']
      : [3, 'Inne begynner de fleste plantene å vokse igjen når dagene blir lengre i mars.'];
  return {
    date: nextOccurrence(month as number, 1, today),
    reason: reason as string,
    signs: bulb ? 'Grønne skudd som stikker opp av jorda.' : 'Nye skudd eller blader, eller at jorda tørker raskere.',
    source: 'regel',
  };
}

export type WakePlantInfo = {
  name: string;
  commonName: string | null;
  latinName: string | null;
  lifespan: string | null;
  status: string;
  notes: string | null;
  outdoor: boolean;
  zoneName: string | null;
  locationName: string | null;
};

export function wakePrompt({
  plant,
  city,
  today,
  climate,
  coldest,
}: {
  plant: WakePlantInfo;
  city: string | null;
  today: string;
  climate: ClimateSummary | null;
  /** Laveste målte temperatur siste 12 måneder for stedet */
  coldest: number | null;
}) {
  const art = [plant.commonName && plant.commonName !== plant.name ? plant.commonName : null, plant.latinName].filter(Boolean).join(', ');
  const place = [plant.locationName, plant.zoneName].filter(Boolean).join(' › ');
  const lines = [
    `Planten: «${plant.name}»${art ? ` (${art})` : ''}${plant.lifespan ? `, ${plant.lifespan}` : ''}`,
    `Status nå: ${plant.status === 'dvale' ? 'i dvale' : plant.status}`,
    `Står ${plant.outdoor ? 'ute' : 'inne'}${place ? ` (${place})` : ''}`,
    plant.notes && `Notater: ${plant.notes.replace(/\s+/g, ' ').slice(0, 300)}`,
    climateLine(climate),
    coldest != null && `Laveste målte temperatur siste 12 måneder: ${String(coldest).replace('.', ',')} °C`,
  ].filter(Boolean);
  return `Du er en norsk planteekspert. Foreslå når planten bør vekkes opp fra dvale.
Brukeren bor i ${city || 'Norge'} (norsk klima). Dato i dag: ${today} (${MONTHS[Number(today.slice(5, 7)) - 1]}).

${lines.join('\n')}

Velg en dato i framtiden (senest 14 måneder fram) som passer arten og stedet: for planter ute tenk på når frosten slipper og jorda varmes; for innendørs planter når lyset og dagene blir lengre. Bruk målt klima hvis det finnes.

Svar KUN med JSON:
{
  "date": "YYYY-MM-DD",
  "reason": "1–2 korte setninger på norsk om hvorfor akkurat denne datoen",
  "signs": "kort på norsk: hva brukeren skal se etter, f.eks. grønne skudd i jorda",
  "confidence": "høy" | "middels" | "lav"
}`;
}

export type AskAi = () => Promise<WakeReply | null>;

/**
 * Rekkefølge: årsplanen, så AI, så fast regel. AI-feil og ugyldige datoer går videre til neste kilde.
 * `askAi` kan kaste; det regnes som «ingen forslag».
 */
/** Handlingen fra årsplanen; korte stikkord får litt ramme rundt seg */
const planReason = (action: string, date: string) => {
  const month = MONTHS[Number(date.slice(5, 7)) - 1];
  const a = action.trim();
  return a.length >= 30 ? a : `Årsplanen har «${a || 'Vekk opp'}» i ${month}.`;
};

export async function resolveWakeSuggestion({
  aiPlan,
  plant,
  today,
  askAi,
}: {
  aiPlan: unknown;
  plant: Pick<WakePlantInfo, 'name' | 'commonName' | 'latinName' | 'outdoor'>;
  today: string;
  askAi: AskAi | null;
}): Promise<WakeSuggestion> {
  const planDate = suggestWakeUp(aiPlan, today);
  if (planDate && validWakeDate(planDate, today)) {
    const entry = (aiPlan as { annualPlan?: { month?: unknown; action?: unknown }[] }).annualPlan?.find(
      (e) => typeof e.action === 'string' && Number(e.month) === Number(planDate.slice(5, 7)) && /vekk|våkn/i.test(e.action),
    );
    return {
      date: planDate,
      reason: planReason(typeof entry?.action === 'string' ? entry.action : '', planDate),
      signs: null,
      source: 'årsplan',
    };
  }
  if (askAi) {
    try {
      const r = await askAi();
      if (r && validWakeDate(r.date, today)) return { date: r.date, reason: r.reason, signs: r.signs, source: 'ai' };
    } catch (e) {
      console.error('Vekk-opp-forslag fra AI feilet:', e instanceof Error ? e.message : e);
    }
  }
  return ruleSuggestion(plant, today);
}

// Svar fra Gemini bufres per plante i 24 timer (minnet, nullstilles ved omstart)
const TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; reply: WakeReply }>();
export const cachedReply = (plantId: string, now = Date.now()) => {
  const hit = cache.get(plantId);
  return hit && now - hit.at < TTL_MS ? hit.reply : null;
};
export const cacheReply = (plantId: string, reply: WakeReply, now = Date.now()) => {
  cache.set(plantId, { at: now, reply });
};
export const clearWakeCache = () => cache.clear();
