import type { QueryClient } from '@tanstack/react-query';
import { api } from './api';

export type BulkType = 'vanning' | 'gjødsling' | 'dusjing' | 'egen';

export type BulkVars = {
  plantIds: string[];
  taskType: BulkType;
  customLabel?: string;
  occurredOn?: string;
  fertilizerId?: string | null;
};

const refresh = (qc: QueryClient) =>
  Promise.all([qc.invalidateQueries({ queryKey: ['tasks'] }), qc.invalidateQueries({ queryKey: ['plants'] })]);

export async function bulkCare(qc: QueryClient, vars: BulkVars) {
  const res = await api<{ eventIds: string[] }>('/tasks/bulk', { method: 'POST', body: JSON.stringify(vars) });
  await refresh(qc);
  return res;
}

export async function undoBulk(qc: QueryClient, eventIds: string[]) {
  await api('/events/undo', { method: 'POST', body: JSON.stringify({ eventIds }) });
  await refresh(qc);
}
