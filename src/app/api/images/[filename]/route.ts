import { NextRequest } from 'next/server';
import { IMAGES_DIR } from '@/lib/data/db';
import fs from 'fs/promises';
import path from 'path';

export async function GET(_req: NextRequest, ctx: RouteContext<'/api/images/[filename]'>) {
  const { filename } = await ctx.params;

  // Prevent path traversal
  const safe = path.basename(filename);
  const filePath = path.join(IMAGES_DIR, safe);

  try {
    const buffer = await fs.readFile(filePath);
    return new Response(buffer, {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
}
