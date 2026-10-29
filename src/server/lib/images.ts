import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { env } from '../env';

// Felles bildebehandling for opplasting og v1-import.
// Hvert bilde lagres som <fileBase>-128.webp, -512.webp og -1600.webp i IMAGE_DIR.

export const IMAGE_SIZES = [128, 512, 1600] as const;

export const imageDir = () => path.resolve(env.IMAGE_DIR);

const variantPath = (fileBase: string, size: number) => path.join(imageDir(), `${fileBase}-${size}.webp`);

/** Bredde og høyde slik bildet vises (EXIF-rotasjon tatt hensyn til). Kaster hvis sharp ikke kan lese filen. */
export async function imageSize(input: string | Buffer) {
  const meta = await sharp(input).metadata();
  const rotated = (meta.orientation ?? 1) >= 5;
  return { width: (rotated ? meta.height : meta.width) ?? null, height: (rotated ? meta.width : meta.height) ?? null };
}

/** Lager alle størrelsene. `skipExisting` lar importen kjøres flere ganger uten å regne om. */
export async function writeVariants(input: string | Buffer, fileBase: string, { skipExisting = false } = {}) {
  await mkdir(imageDir(), { recursive: true });
  for (const size of IMAGE_SIZES) {
    const out = variantPath(fileBase, size);
    if (skipExisting && existsSync(out)) continue;
    await sharp(input).rotate().resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(out);
  }
}

/** Sletter alle størrelsene; filer som mangler ignoreres */
export async function deleteVariants(fileBase: string) {
  // fileBase lages av oss (UUID), men sjekk likevel at ingenting peker utenfor mappen
  if (!/^[\w-]+$/.test(fileBase)) throw new Error(`Ugyldig filnavn: ${fileBase}`);
  await Promise.all(IMAGE_SIZES.map((size) => rm(variantPath(fileBase, size), { force: true })));
}
