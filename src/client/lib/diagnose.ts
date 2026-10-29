import { api, ApiError } from './api';

// Diagnose med chat (server: routes/diagnose.ts)

export type Severity = 'mild' | 'moderat' | 'alvorlig';

export type DiagnosisResult = {
  plantGuess?: string;
  healthy: boolean;
  summary?: string;
  diagnosis: string;
  cause?: string;
  treatment: string[];
  prevention?: string;
  severity?: Severity;
};

export type ChatMessage = { role: 'user' | 'model'; text: string };

/** Serveren tar imot maks 30 meldinger (15 spørsmål) */
export const MAX_CHAT = 30;
export const MAX_FILES = 3;

const base = (plantId: string) => `/api/plants/${encodeURIComponent(plantId)}/diagnose`;

/** Multipart med fetch (api() setter JSON-header) */
export async function analyze(plantId: string, files: File[], description: string) {
  const body = new FormData();
  for (const f of files) body.append('files', f);
  body.append('description', description);
  const res = await fetch(base(plantId), { method: 'POST', body, credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return res.json() as Promise<{ diagnoseId: string; result: DiagnosisResult }>;
}

type FollowUp = { diagnoseId: string | null; description: string; result: DiagnosisResult; messages: ChatMessage[] };

export const askFollowUp = (plantId: string, body: FollowUp) =>
  api<{ reply: string }>(`/plants/${encodeURIComponent(plantId)}/diagnose/chat`, { method: 'POST', body: JSON.stringify(body) });

export const saveDiagnosis = (plantId: string, body: FollowUp) =>
  api<{ eventId: string; photos: number; imagesExpired: boolean }>(`/plants/${encodeURIComponent(plantId)}/diagnose/save`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

/** Forkaster de midlertidige bildene når siden forlates uten lagring */
export const discardDiagnosis = (plantId: string, diagnoseId: string) =>
  fetch(`${base(plantId)}/${encodeURIComponent(diagnoseId)}`, { method: 'DELETE', credentials: 'same-origin', keepalive: true }).catch(() => {});
