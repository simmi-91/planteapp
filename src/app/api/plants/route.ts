import { NextRequest } from 'next/server';
import { readPlants, writePlants } from '@/lib/data/db';
import type { Plant } from '@/lib/types';

export async function GET() {
  const plants = await readPlants();
  return Response.json(plants);
}

export async function POST(req: NextRequest) {
  const body = await req.json() as Omit<Plant, 'id' | 'createdAt' | 'photoHistory'>;
  const plants = await readPlants();

  const newPlant: Plant = {
    ...body,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    photoHistory: [],
    lifecycleHistory: body.lifecycleHistory ?? [],
  };

  plants.push(newPlant);
  await writePlants(plants);

  return Response.json(newPlant, { status: 201 });
}
