import { NextRequest } from 'next/server';
import { readPlants, writePlants, IMAGES_DIR } from '@/lib/data/db';
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

export async function POST(req: NextRequest, ctx: RouteContext<'/api/plants/[id]/photo'>) {
  const { id } = await ctx.params;
  const plants = await readPlants();
  const idx = plants.findIndex((p) => p.id === id);
  if (idx === -1) return Response.json({ error: 'Not found' }, { status: 404 });

  const formData = await req.formData();
  const file = formData.get('photo') as File | null;
  if (!file) return Response.json({ error: 'No photo' }, { status: 400 });

  await fs.mkdir(IMAGES_DIR, { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  const filename = `${id}-${Date.now()}.webp`;
  const outputPath = path.join(IMAGES_DIR, filename);

  await sharp(buffer).webp({ quality: 85 }).toFile(outputPath);

  // Delete old photo file if replacing
  const oldPhoto = plants[idx].photo;
  if (oldPhoto) {
    const oldFilename = oldPhoto.split('/').pop();
    if (oldFilename) {
      await fs.unlink(path.join(IMAGES_DIR, oldFilename)).catch(() => {});
    }
  }

  plants[idx].photo = `/api/images/${filename}`;
  await writePlants(plants);

  return Response.json({ photo: plants[idx].photo });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<'/api/plants/[id]/photo'>) {
  const { id } = await ctx.params;
  const plants = await readPlants();
  const idx = plants.findIndex((p) => p.id === id);
  if (idx === -1) return Response.json({ error: 'Not found' }, { status: 404 });

  const photo = plants[idx].photo;
  if (photo) {
    const filename = photo.split('/').pop();
    if (filename) {
      await fs.unlink(path.join(IMAGES_DIR, filename)).catch(() => {});
    }
    plants[idx].photo = undefined;
    await writePlants(plants);
  }

  return new Response(null, { status: 204 });
}
