import { NextRequest } from 'next/server';
import { readSettings, writeSettings } from '@/lib/data/db';

export async function GET() {
  const data = await readSettings();
  return Response.json(data);
}

export async function PUT(req: NextRequest) {
  const updates = await req.json();
  const current = await readSettings();
  const merged = {
    locations: updates.locations ?? current.locations,
    pots: updates.pots ?? current.pots,
    fertilizers: updates.fertilizers ?? current.fertilizers,
    settings: updates.settings ? { ...current.settings, ...updates.settings } : current.settings,
  };
  await writeSettings(merged);
  return Response.json(merged);
}
