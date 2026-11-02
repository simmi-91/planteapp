import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import sharp from 'sharp';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { events, fertilizers, locations, photos, plants, pots, schedules, userSettings, zones } from '../db/schema';
import {
  buildChatContents,
  buildDiagnosePrompt,
  buildSummaryContents,
  CHAT_SYSTEM,
  chatHistorySchema,
  DIAGNOSE_SYSTEM,
  diagnosisSchema,
  plainText,
  type DiagnoseContext,
  type DiagnosisNote,
} from '../lib/diagnose';
import { climateSummary } from '../lib/climateSummary';
import { addDays, userToday } from '../lib/due';
import { GeminiError, geminiJson, geminiText, imagePart } from '../lib/gemini';
import { deleteVariants, imageSize, writeVariants } from '../lib/images';
import { jsonBody, UUID_RE } from '../lib/validate';

// Diagnose med chat. Montert på /plants:
//   POST   /plants/:id/diagnose              multipart: files (1–3 bilder), description → { diagnoseId, result }
//   POST   /plants/:id/diagnose/chat         { diagnoseId, description, result, messages } → { reply }
//   POST   /plants/:id/diagnose/save         { diagnoseId, description, result, messages } → { eventId, photos }
//   DELETE /plants/:id/diagnose/:diagnoseId  forkaster bildene
//
// Bildene skaleres ned til maks 1600 px webp og legges i en midlertidig mappe (utenfor IMAGE_DIR),
// så chatten kan sende dem til Gemini igjen. De blir vanlige plantebilder først ved «Lagre i loggen».
// Ulagrede diagnoser slettes etter et døgn (ryddes ved neste diagnose) eller når siden forlates.

const MAX_FILES = 3;
const MAX_FILE = 20 * 1024 * 1024;
const LOG_DAYS = 42;
const TEMP_TTL_MS = 24 * 60 * 60 * 1000;
const tempRoot = () => path.join(tmpdir(), 'planteapp-diagnose');
const tempDir = (userId: string, diagnoseId: string) => path.join(tempRoot(), userId, diagnoseId);

const ownPlant = async (userId: string, id: string) =>
  UUID_RE.test(id) ? (await db.select().from(plants).where(and(eq(plants.id, id), eq(plants.userId, userId))))[0] : undefined;

/** Fjerner midlertidige diagnoser eldre enn et døgn (alle brukere) */
async function sweepTemp() {
  const now = Date.now();
  const users = await readdir(tempRoot()).catch(() => []);
  for (const u of users) {
    for (const d of await readdir(path.join(tempRoot(), u)).catch(() => [])) {
      const dir = path.join(tempRoot(), u, d);
      const s = await stat(dir).catch(() => null);
      if (s && now - s.mtimeMs > TEMP_TTL_MS) await rm(dir, { recursive: true, force: true });
    }
  }
}

/** Bildene og metadata for en midlertidig diagnose, eller null hvis den er borte eller gjelder en annen plante */
async function loadTemp(userId: string, plantId: string, diagnoseId: string) {
  if (!UUID_RE.test(diagnoseId)) return null;
  const dir = tempDir(userId, diagnoseId);
  try {
    const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')) as { plantId: string; count: number };
    if (meta.plantId !== plantId) return null;
    const images = await Promise.all(Array.from({ length: meta.count }, (_, i) => readFile(path.join(dir, `${i}.webp`))));
    return { dir, images };
  } catch {
    return null;
  }
}

/** Plantens forhold og siste ukers logg til prompten */
async function loadContext(userId: string, plant: typeof plants.$inferSelect): Promise<DiagnoseContext> {
  const today = await userToday(userId);
  const [[place], [settings], sched, log, diagnoses] = await Promise.all([
    db
      .select({ zone: zones, location: locations, pot: pots })
      .from(plants)
      .leftJoin(zones, eq(zones.id, plants.zoneId))
      .leftJoin(locations, eq(locations.id, zones.locationId))
      .leftJoin(pots, eq(pots.id, plants.potId))
      .where(eq(plants.id, plant.id)),
    db.select({ city: userSettings.city }).from(userSettings).where(eq(userSettings.userId, userId)),
    db
      .select({ taskType: schedules.taskType, customLabel: schedules.customLabel, intervalDays: schedules.intervalDays, enabled: schedules.enabled })
      .from(schedules)
      .where(and(eq(schedules.userId, userId), eq(schedules.plantId, plant.id))),
    db
      .select({
        occurredOn: events.occurredOn,
        kind: events.kind,
        type: events.type,
        outcome: events.outcome,
        note: events.note,
        fertilizerName: fertilizers.name,
        fertilizerType: fertilizers.type,
        npk: fertilizers.npk,
      })
      .from(events)
      .leftJoin(fertilizers, and(eq(fertilizers.id, events.fertilizerId), eq(fertilizers.userId, userId)))
      .where(and(eq(events.userId, userId), eq(events.plantId, plant.id), gte(events.occurredOn, addDays(today, -LOG_DAYS))))
      .orderBy(desc(events.occurredOn), desc(events.createdAt))
      .limit(80),
    db
      .select({ occurredOn: events.occurredOn, note: events.note })
      .from(events)
      .where(and(eq(events.userId, userId), eq(events.plantId, plant.id), inArray(events.type, ['diagnostisert', 'friskmeldt'])))
      .orderBy(desc(events.occurredOn))
      .limit(5),
  ]);
  const { zone, location, pot } = place ?? { zone: null, location: null, pot: null };
  const climate = location ? await climateSummary(userId, location.id, 30, today) : null;
  return {
    today,
    climate,
    city: settings?.city ?? null,
    plant,
    location,
    zone,
    pot,
    schedules: sched,
    log: log.map(({ fertilizerName, fertilizerType, npk, ...e }) => ({
      ...e,
      fertilizer: fertilizerName ? { name: fertilizerName, type: fertilizerType ?? 'annet', npk } : null,
    })),
    diagnoses,
  };
}

/** AI-feil som tydelig melding til klienten (503 uten nøkkel, 429 kvote, 502 ellers) */
function aiError(e: unknown) {
  if (e instanceof GeminiError) return { status: (e.status === 503 || e.status === 429 ? e.status : 502) as 503 | 429 | 502, error: e.message };
  console.error('Diagnose feilet:', e);
  return { status: 502 as const, error: 'AI-tjenesten svarte ikke.' };
}

const followUpSchema = z.object({
  diagnoseId: z.string().max(36).nullable().optional(),
  description: z.string().max(2000).default(''),
  // Diagnosen slik klienten fikk den (valideres på nytt)
  result: diagnosisSchema,
});
const chatSchema = followUpSchema.extend({ messages: chatHistorySchema });
// Ved lagring kan samtalen være tom, og den kan slutte med AI-ens svar
const saveSchema = followUpSchema.extend({
  messages: z.array(z.object({ role: z.enum(['user', 'model']), text: z.string().trim().min(1).max(6000) })).max(31).default([]),
});

export const diagnoseRoutes = new Hono<AuthEnv>()
  .post(
    '/:id/diagnose',
    bodyLimit({ maxSize: MAX_FILES * MAX_FILE, onError: (c) => c.json({ error: 'Bildene er for store (maks 20 MB hver)' }, 413) }),
    async (c) => {
      const userId = c.get('user').id;
      const plant = await ownPlant(userId, c.req.param('id'));
      if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
      const body = await c.req.parseBody({ all: true }).catch(() => null);
      const raw = body?.files;
      const files = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter((f): f is File => f instanceof File && f.size > 0);
      if (files.length === 0) return c.json({ error: 'Legg ved minst ett bilde' }, 400);
      if (files.length > MAX_FILES) return c.json({ error: `Maks ${MAX_FILES} bilder` }, 400);
      if (files.some((f) => f.size > MAX_FILE)) return c.json({ error: 'Bildet er for stort (maks 20 MB)' }, 413);
      const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 2000) : '';

      // Ned til maks 1600 px webp før de sendes videre
      let images: Buffer[];
      try {
        images = await Promise.all(
          files.map(async (f) =>
            sharp(Buffer.from(await f.arrayBuffer()))
              .rotate()
              .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
              .webp({ quality: 80 })
              .toBuffer(),
          ),
        );
      } catch {
        return c.json({ error: 'Bildeformatet støttes ikke' }, 400);
      }

      void sweepTemp().catch((e) => console.error('Rydding av diagnosebilder feilet:', e));
      const ctx = await loadContext(userId, plant);
      let result;
      try {
        result = await geminiJson(
          userId,
          [{ role: 'user', parts: [...images.map((b) => imagePart(b)), { text: buildDiagnosePrompt(ctx, description, images.length) }] }],
          diagnosisSchema,
          DIAGNOSE_SYSTEM,
        );
      } catch (e) {
        const { status, error } = aiError(e);
        return c.json({ error }, status);
      }

      const diagnoseId = randomUUID();
      const dir = tempDir(userId, diagnoseId);
      await mkdir(dir, { recursive: true });
      await Promise.all(images.map((b, i) => writeFile(path.join(dir, `${i}.webp`), b)));
      await writeFile(path.join(dir, 'meta.json'), JSON.stringify({ plantId: plant.id, count: images.length }));
      return c.json({ diagnoseId, result });
    },
  )
  .post('/:id/diagnose/chat', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id'));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const parsed = chatSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Ugyldig forespørsel' }, 400);
    const { diagnoseId, description, result, messages } = parsed.data;
    const [ctx, temp] = await Promise.all([loadContext(userId, plant), diagnoseId ? loadTemp(userId, plant.id, diagnoseId) : null]);
    try {
      const contents = buildChatContents(ctx, description, (temp?.images ?? []).map((b) => imagePart(b)), result, messages);
      const reply = plainText(await geminiText(userId, contents, CHAT_SYSTEM));
      return c.json({ reply });
    } catch (e) {
      const { status, error } = aiError(e);
      return c.json({ error }, status);
    }
  })
  // Milepælen Diagnostisert med note = JSON (v1-formatet). Bildene blir plantebilder koblet til hendelsen.
  .post('/:id/diagnose/save', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id'));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const parsed = saveSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Ugyldig forespørsel' }, 400);
    const { diagnoseId, description, result, messages } = parsed.data;

    // Sammendrag av chatten; lagringen skal ikke feile om AI-en ikke svarer
    let chatSummary: string | undefined;
    if (messages.some((m) => m.role === 'user')) {
      chatSummary = await geminiText(userId, buildSummaryContents(result, messages))
        .then((s) => plainText(s).slice(0, 1500))
        .catch((e) => {
          console.error('Sammendrag av diagnosechat feilet:', e instanceof Error ? e.message : e);
          return undefined;
        });
    }
    const note: DiagnosisNote = { ...result, ...(description && { description }), ...(chatSummary && { chatSummary }) };

    const temp = diagnoseId ? await loadTemp(userId, plant.id, diagnoseId) : null;
    const today = await userToday(userId);
    const eventId = randomUUID();
    const saved: { id: string; width: number | null; height: number | null }[] = [];
    try {
      for (const img of temp?.images ?? []) {
        const id = randomUUID();
        await writeVariants(img, id);
        saved.push({ id, ...(await imageSize(img)) });
      }
      await db.transaction(async (tx) => {
        await tx.insert(events).values({
          id: eventId,
          userId,
          plantId: plant.id,
          kind: 'milepæl',
          type: 'diagnostisert',
          occurredOn: today,
          note: JSON.stringify(note),
          source: 'app',
        });
        for (const s of saved) {
          await tx.insert(photos).values({ id: s.id, userId, plantId: plant.id, eventId, takenOn: today, fileBase: s.id, width: s.width, height: s.height });
        }
        // Som vanlig opplasting: første bilde blir forside hvis planten ikke har en
        if (saved.length && !plant.coverPhotoId) {
          await tx.update(plants).set({ coverPhotoId: saved[0].id }).where(and(eq(plants.id, plant.id), eq(plants.userId, userId)));
        }
      });
    } catch (e) {
      await Promise.all(saved.map((s) => deleteVariants(s.id)));
      throw e;
    }
    if (temp) await rm(temp.dir, { recursive: true, force: true });
    return c.json({ eventId, photos: saved.length, imagesExpired: !!diagnoseId && !temp }, 201);
  })
  .delete('/:id/diagnose/:diagnoseId', async (c) => {
    const userId = c.get('user').id;
    const diagnoseId = c.req.param('diagnoseId');
    if (!UUID_RE.test(diagnoseId)) return c.json({ error: 'Ugyldig id' }, 400);
    const plant = await ownPlant(userId, c.req.param('id'));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const temp = await loadTemp(userId, plant.id, diagnoseId);
    if (temp) await rm(temp.dir, { recursive: true, force: true });
    return c.json({ ok: true as const });
  });
