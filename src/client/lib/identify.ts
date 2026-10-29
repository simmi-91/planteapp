import { ApiError } from './api';

// Gjenkjenning av plante og frøpose (server: routes/identify.ts)

export type Lifespan = 'staude' | 'ettårig';
export type Confidence = 'høy' | 'middels' | 'lav';

export type PlantId = {
  name: string;
  latinName: string | null;
  lifespan: Lifespan | null;
  confidence: Confidence;
  notes: string | null;
  alternatives: { name: string; latinName: string | null; lifespan: Lifespan | null; why: string | null }[];
};

export type SeedPacket = {
  name: string;
  variety: string | null;
  latinName: string | null;
  lifespan: Lifespan | null;
  confidence: Confidence;
  sowingInfo: { sowing: string | null; indoorStart: string | null; transplanting: string | null; spacing: string | null; daysToMaturity: string | null };
  notes: string | null;
};

export type IdentifyKind = 'plant' | 'seed-packet';

/** Det skjemaet fylles med. `photo` er bildet som ble brukt, hvis brukeren vil beholde det. */
export type IdentifyFill = {
  name: string;
  commonName: string | null;
  latinName: string | null;
  lifespan: Lifespan | null;
  notes: string | null;
  photo: { file: File; first: boolean } | null;
};

/** Multipart med fetch (api() setter JSON-header) */
export async function identify<K extends IdentifyKind>(kind: K, file: File, signal?: AbortSignal) {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch(`/api/identify/${kind}`, { method: 'POST', body, credentials: 'same-origin', signal });
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return res.json() as Promise<K extends 'plant' ? PlantId : SeedPacket>;
}

export const SOWING_LABELS: [keyof SeedPacket['sowingInfo'], string][] = [
  ['sowing', 'Såing'],
  ['indoorStart', 'Forkultivering'],
  ['transplanting', 'Utplanting'],
  ['spacing', 'Avstand'],
  ['daysToMaturity', 'Modningstid'],
];

/** Såtipsene og notatene som tekst til notatfeltet */
export function seedNotes(s: SeedPacket) {
  const lines = SOWING_LABELS.flatMap(([k, label]) => (s.sowingInfo[k] ? [`${label}: ${s.sowingInfo[k]}`] : []));
  return [lines.join('\n'), s.notes].filter(Boolean).join('\n\n') || null;
}

/** «Tomat 'Gardener's Delight'» */
export const seedName = (s: SeedPacket) => (s.variety ? `${s.name} '${s.variety}'` : s.name);
