import { NextRequest } from 'next/server';
import { readSettings } from '@/lib/data/db';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export async function POST(req: NextRequest) {
  const { prompt, model, imageBase64, mimeType, contents: rawContents } = await req.json() as {
    prompt?: string;
    model?: string;
    imageBase64?: string;
    mimeType?: string;
    contents?: unknown[];
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'Ingen Gemini API-nøkkel satt. Legg til GEMINI_API_KEY i .env.' }, { status: 400 });
  }

  const { settings } = await readSettings();
  const modelId = model ?? settings.geminiModel ?? 'gemini-2.5-flash';
  const url = `${GEMINI_BASE}/${modelId}:generateContent?key=${apiKey}`;

  let geminiContents: unknown[];
  if (rawContents) {
    geminiContents = rawContents;
  } else {
    const parts: unknown[] = [{ text: prompt }];
    if (imageBase64 && mimeType) {
      parts.push({ inlineData: { mimeType, data: imageBase64 } });
    }
    geminiContents = [{ parts }];
  }

  const upstream = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: geminiContents }),
  });

  if (!upstream.ok) {
    const errorText = await upstream.text().catch(() => '');
    return Response.json(
      { error: `Gemini API-feil (${upstream.status}): ${errorText || upstream.statusText}` },
      { status: upstream.status }
    );
  }

  const data = await upstream.json();
  const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    return Response.json({ error: 'Gemini returnerte ingen tekst.' }, { status: 502 });
  }

  return Response.json({ text });
}
