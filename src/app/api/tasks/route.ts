import { NextRequest } from 'next/server';
import { readTasks, writeTasks } from '@/lib/data/db';
import type { CareTask } from '@/lib/types';

export async function GET() {
  const tasks = await readTasks();
  return Response.json(tasks);
}

export async function POST(req: NextRequest) {
  const body = await req.json() as Omit<CareTask, 'id'> | Array<Omit<CareTask, 'id'>>;
  const tasks = await readTasks();

  const inputs = Array.isArray(body) ? body : [body];
  const newTasks: CareTask[] = inputs.map((t) => ({ ...t, id: crypto.randomUUID() }));

  tasks.push(...newTasks);
  await writeTasks(tasks);

  return Response.json(Array.isArray(body) ? newTasks : newTasks[0], { status: 201 });
}
