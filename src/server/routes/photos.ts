import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { photos } from '../db/schema';
import { env } from '../env';
import { UUID_RE } from '../lib/validate';

const SIZES = new Set(['128', '512', '1600']);

export const photoRoutes = new Hono<AuthEnv>().get('/:id/:size', async (c) => {
  const { id, size } = c.req.param();
  // id må være UUID og størrelsen kjent, så ingenting kan peke utenfor bildemappen
  if (!UUID_RE.test(id) || !SIZES.has(size)) return c.json({ error: 'Fant ikke bildet' }, 404);
  const [photo] = await db
    .select({ fileBase: photos.fileBase })
    .from(photos)
    .where(and(eq(photos.id, id), eq(photos.userId, c.get('user').id)));
  if (!photo) return c.json({ error: 'Fant ikke bildet' }, 404);

  const dir = path.resolve(env.IMAGE_DIR);
  const file = path.resolve(dir, `${photo.fileBase}-${size}.webp`);
  if (path.dirname(file) !== dir) return c.json({ error: 'Fant ikke bildet' }, 404);
  const data = await readFile(file).catch(() => null);
  if (!data) return c.json({ error: 'Fant ikke bildet' }, 404);
  c.header('Cache-Control', 'private, max-age=31536000, immutable');
  c.header('Content-Type', 'image/webp');
  return c.body(new Uint8Array(data));
});
