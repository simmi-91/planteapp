export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return res.json() as Promise<T>;
}

export type Me = { id: string; email: string; name: string | null; avatarUrl: string | null };

export type Settings = {
  handedness: 'left' | 'right';
  city: string | null;
  /** Desimaltall som tekst (MySQL decimal) */
  latitude: string | null;
  longitude: string | null;
  notifyTime: string;
  defaultSnoozeDays: number;
  defaultFertilizerId: string | null;
  /** Hjemmet borte (inkludert begge dager) */
  awayFrom: string | null;
  awayUntil: string | null;
};
