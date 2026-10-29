import { eq } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import sharp from 'sharp';
import type { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { userSettings } from '../db/schema';
import { userToday } from '../lib/due';
import { GeminiError, geminiJson, imagePart } from '../lib/gemini';
import { plantIdPrompt, plantIdSchema, seedPacketPrompt, seedPacketSchema, type PromptContext } from '../lib/identify';

// Gjenkjenning fra bilde i skjemaet for ny plante. Bildet lagres ikke her;
// klienten laster det opp som vanlig plantebilde når planten lagres.

const MAX_UPLOAD = 20 * 1024 * 1024;
const upload = bodyLimit({ maxSize: MAX_UPLOAD, onError: (c) => c.json({ error: 'Bildet er for stort (maks 20 MB)' }, 413) });

/** Leser feltet «file» og skalerer ned til maks 1600 px webp (nok for Gemini, og raskere) */
async function readImage(c: Context<AuthEnv>) {
  const body = await c.req.parseBody().catch(() => null);
  const file = body?.file;
  if (!(file instanceof File) || file.size === 0) return null;
  const input = Buffer.from(await file.arrayBuffer());
  return sharp(input)
    .rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer()
    .catch(() => null);
}

async function context(userId: string): Promise<PromptContext> {
  const [s] = await db.select({ city: userSettings.city }).from(userSettings).where(eq(userSettings.userId, userId));
  return { city: s?.city ?? null, today: await userToday(userId) };
}

async function ask<S extends z.ZodType>(c: Context<AuthEnv>, prompt: (ctx: PromptContext) => string, schema: S) {
  const image = await readImage(c);
  if (!image) return { error: c.json({ error: 'Mangler bilde, eller bildeformatet støttes ikke' }, 400) };
  const userId = c.get('user').id;
  try {
    const result = await geminiJson(userId, [{ role: 'user', parts: [imagePart(image), { text: prompt(await context(userId)) }] }], schema);
    return { result };
  } catch (e) {
    if (e instanceof GeminiError) return { error: c.json({ error: e.message }, e.status as 429 | 502 | 503) };
    throw e;
  }
}

export const identifyRoutes = new Hono<AuthEnv>()
  .post('/plant', upload, async (c) => {
    const r = await ask(c, plantIdPrompt, plantIdSchema);
    if (r.error) return r.error;
    const { isPlant, ...rest } = r.result;
    if (!isPlant || !rest.name) return c.json({ error: 'Fant ingen plante på bildet. Prøv et nærmere bilde av blader eller blomster.' }, 422);
    return c.json({ ...rest, name: rest.name });
  })
  .post('/seed-packet', upload, async (c) => {
    const r = await ask(c, seedPacketPrompt, seedPacketSchema);
    if (r.error) return r.error;
    const { isSeedPacket, ...rest } = r.result;
    if (!isSeedPacket || !rest.name) return c.json({ error: 'Klarte ikke å lese en frøpose på bildet. Ta bildet rett forfra med teksten skarp.' }, 422);
    return c.json({ ...rest, name: rest.name });
  });
