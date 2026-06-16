import { NextRequest } from 'next/server';
import { readTasks, writeTasks } from '@/lib/data/db';

export async function PUT(req: NextRequest, ctx: RouteContext<'/api/tasks/[id]'>) {
  const { id } = await ctx.params;
  const updates = await req.json();
  const tasks = await readTasks();
  const idx = tasks.findIndex((t) => t.id === id);
  if (idx === -1) return Response.json({ error: 'Not found' }, { status: 404 });

  const merged = { ...tasks[idx], ...updates };
  for (const [key, val] of Object.entries(updates)) {
    if (val === null) delete (merged as Record<string, unknown>)[key];
  }
  tasks[idx] = merged;
  await writeTasks(tasks);
  return Response.json(tasks[idx]);
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<'/api/tasks/[id]'>) {
  const { id } = await ctx.params;
  const tasks = await readTasks();
  if (!tasks.some((t) => t.id === id)) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  await writeTasks(tasks.filter((t) => t.id !== id));
  return new Response(null, { status: 204 });
}
