// Felles Gemini-klient. Kalles bare fra serveren (nøkkelen når aldri nettleseren).
// Svar som skal brukes i appen hentes som JSON og valideres med zod.
import type { z } from 'zod';
import { env } from '../env';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };
export type GeminiContent = { role: 'user' | 'model'; parts: GeminiPart[] };

export class GeminiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const geminiEnabled = () => !!env.GEMINI_API_KEY;

const TIMEOUT_MS = 45_000;

// Enkel grense per bruker så en feil i klienten ikke brenner kvoten (gratisnivået er begrenset)
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 60;
const calls = new Map<string, number[]>();
function rateLimit(userId: string) {
  const now = Date.now();
  const recent = (calls.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) throw new GeminiError(429, 'For mange AI-forespørsler. Prøv igjen om litt.');
  recent.push(now);
  calls.set(userId, recent);
}

async function generate(userId: string, contents: GeminiContent[], json: boolean, system?: string) {
  if (!env.GEMINI_API_KEY) throw new GeminiError(503, 'AI er ikke satt opp (GEMINI_API_KEY mangler).');
  rateLimit(userId);
  const res = await fetch(`${BASE}/${env.GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    // Overbelastet modell kan henge lenge; gi heller en tydelig feil
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents,
      ...(system && { systemInstruction: { parts: [{ text: system }] } }),
      generationConfig: json ? { responseMimeType: 'application/json' } : undefined,
    }),
  }).catch((err: unknown) => {
    if (err instanceof Error && err.name === 'TimeoutError') throw new GeminiError(504, 'AI-tjenesten brukte for lang tid. Prøv igjen.');
    throw new GeminiError(502, 'Fikk ikke kontakt med AI-tjenesten.');
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error(`Gemini ${res.status}: ${detail.slice(0, 500)}`);
    throw new GeminiError(res.status === 429 ? 429 : 502, res.status === 429 ? 'AI-kvoten er brukt opp for nå.' : 'AI-tjenesten svarte ikke.');
  }
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
  if (!text) throw new GeminiError(502, 'AI-tjenesten ga et tomt svar.');
  return text;
}

/** Fritt tekstsvar (f.eks. chat) */
export function geminiText(userId: string, contents: GeminiContent[], system?: string) {
  return generate(userId, contents, false, system);
}

/** JSON-svar validert mot `schema`. Prøver én gang til hvis svaret ikke passer skjemaet. */
export async function geminiJson<S extends z.ZodType>(
  userId: string,
  contents: GeminiContent[],
  schema: S,
  system?: string,
): Promise<z.infer<S>> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await generate(userId, contents, true, system);
    try {
      const parsed = schema.safeParse(JSON.parse(text));
      if (parsed.success) return parsed.data;
      console.error('Gemini-svar passet ikke skjemaet:', parsed.error.issues.slice(0, 3));
    } catch {
      console.error('Gemini-svar var ikke gyldig JSON');
    }
  }
  throw new GeminiError(502, 'AI-svaret kunne ikke tolkes. Prøv igjen.');
}

/** Bilde fra disk eller opplasting som Gemini-del */
export const imagePart = (buffer: Buffer, mimeType = 'image/webp'): GeminiPart => ({
  inlineData: { mimeType, data: buffer.toString('base64') },
});
