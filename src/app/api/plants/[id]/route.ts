import { NextRequest } from 'next/server';
import { readPlants, writePlants, IMAGES_DIR } from '@/lib/data/db';
import fs from 'fs/promises';
import path from 'path';

export async function GET(_req: NextRequest, ctx: RouteContext<'/api/plants/[id]'>) {
  const { id } = await ctx.params;
  const plants = await readPlants();
  const plant = plants.find((p) => p.id === id);
  if (!plant) return Response.json({ error: 'Not found' }, { status: 404 });
  return Response.json(plant);
}

export async function PUT(req: NextRequest, ctx: RouteContext<'/api/plants/[id]'>) {
  const { id } = await ctx.params;
  const updates = await req.json();
  const plants = await readPlants();
  const idx = plants.findIndex((p) => p.id === id);
  if (idx === -1) return Response.json({ error: 'Not found' }, { status: 404 });

  plants[idx] = { ...plants[idx], ...updates };
  await writePlants(plants);
  return Response.json(plants[idx]);
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<'/api/plants/[id]'>) {
  const { id } = await ctx.params;
  const plants = await readPlants();
  const plant = plants.find((p) => p.id === id);
  if (!plant) return Response.json({ error: 'Not found' }, { status: 404 });

  // Delete photo file if exists
  if (plant.photo) {
    const filename = plant.photo.split('/').pop();
    if (filename) {
      await fs.unlink(path.join(IMAGES_DIR, filename)).catch(() => {});
    }
  }

  await writePlants(plants.filter((p) => p.id !== id));
  return new Response(null, { status: 204 });
}
