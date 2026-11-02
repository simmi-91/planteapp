import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { db } from '../db/client';
import { locations, plants, userSettings, zones } from '../db/schema';
import { dueTasks } from './due';
import { computeForecast, conditionsAt, type MetResponse } from './forecast';

// Vær fra met.no Locationforecast 2.0 (compact). Ingen nøkkel, men met.no krever identifiserbar User-Agent
// og at vi bufrer (respekter `Expires`). Data skal krediteres «MET Norway».

export const USER_AGENT = 'planteapp/2.0 elin91sim@gmail.com';

export * from './forecast';
// ── Henting og buffer ───────────────────────────────────────────────

type CacheEntry = { data: MetResponse; expires: number };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<MetResponse>>();

export async function fetchMet(lat: number, lon: number): Promise<MetResponse> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;
  const pending = inflight.get(key);
  if (pending) return pending;

  const p = (async () => {
    const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`met.no svarte ${res.status}`);
      const data = (await res.json()) as MetResponse;
      const exp = Date.parse(res.headers.get('expires') ?? '');
      // Minst 10 minutter, maks 1 time
      const ttl = Math.min(3600_000, Math.max(600_000, Number.isFinite(exp) ? exp - Date.now() : 3600_000));
      cache.set(key, { data, expires: Date.now() + ttl });
      return data;
    } catch (err) {
      if (hit) return hit.data; // gammelt varsel er bedre enn ingen
      throw err;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

// ── Brukerens planter ───────────────────────────────────────────────

/** Uteplanter som ikke er arkivert eller i dvale */
export async function outdoorPlants(userId: string) {
  return db
    .select({ id: plants.id, name: plants.name })
    .from(plants)
    .innerJoin(zones, eq(zones.id, plants.zoneId))
    .innerJoin(locations, eq(locations.id, zones.locationId))
    .where(and(eq(plants.userId, userId), eq(locations.isOutdoor, true), isNull(plants.archivedAt), ne(plants.status, 'dvale')));
}

/** Forfalte vanninger for regnutsatte uteplanter */
export async function rainSkippable(userId: string, today: string) {
  const due = (await dueTasks(userId, today, today)).filter((t) => t.taskType === 'vanning');
  if (!due.length) return [];
  const exposed = await db
    .select({ id: plants.id })
    .from(plants)
    .innerJoin(zones, eq(zones.id, plants.zoneId))
    .innerJoin(locations, eq(locations.id, zones.locationId))
    .where(and(inArray(plants.id, [...new Set(due.map((t) => t.plantId))]), eq(zones.isRainExposed, true), eq(locations.isOutdoor, true)));
  const ids = new Set(exposed.map((e) => e.id));
  return due.filter((t) => ids.has(t.plantId)).map((t) => ({ scheduleId: t.scheduleId, plantId: t.plantId, plantName: t.plantName }));
}

export async function userPosition(userId: string) {
  const [s] = await db
    .select({ city: userSettings.city, lat: userSettings.latitude, lon: userSettings.longitude, timezone: userSettings.timezone })
    .from(userSettings)
    .where(eq(userSettings.userId, userId));
  if (!s || s.lat == null || s.lon == null) return null;
  return { place: s.city, lat: Number(s.lat), lon: Number(s.lon), timezone: s.timezone };
}

/** Frost de neste 48 timene med antall uteplanter, eller null. Brukes av det daglige varselet. */
export async function frostFor(userId: string, now = new Date()) {
  const pos = await userPosition(userId);
  if (!pos) return null;
  const { frost } = computeForecast(await fetchMet(pos.lat, pos.lon), now, pos.timezone);
  if (!frost) return null;
  return { ...frost, plantCount: (await outdoorPlants(userId)).length, timezone: pos.timezone };
}

// ── Stedssøk (Nominatim, maks 1 forespørsel i sekundet) ─────────────

export type Place = { name: string; lat: number; lon: number };
let lastNominatim = 0;
let queue: Promise<unknown> = Promise.resolve();

function nominatim(path: string): Promise<unknown> {
  const run = async () => {
    const wait = lastNominatim + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastNominatim = Date.now();
    const res = await fetch(`https://nominatim.openstreetmap.org/${path}`, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'nb' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Nominatim svarte ${res.status}`);
    return res.json();
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}

const shortName = (display: string) => display.split(',').slice(0, 2).map((s) => s.trim()).join(', ');

export async function searchPlaces(q: string): Promise<Place[]> {
  const rows = (await nominatim(`search?format=json&countrycodes=no&limit=5&q=${encodeURIComponent(q)}`)) as {
    display_name: string;
    lat: string;
    lon: string;
  }[];
  return rows.map((r) => ({ name: shortName(r.display_name), lat: Number(r.lat), lon: Number(r.lon) }));
}

export async function reversePlace(lat: number, lon: number): Promise<string | null> {
  const r = (await nominatim(`reverse?format=json&zoom=12&lat=${lat}&lon=${lon}`)) as {
    address?: Record<string, string>;
    display_name?: string;
  };
  const a = r.address ?? {};
  return a.city ?? a.town ?? a.village ?? a.suburb ?? a.municipality ?? (r.display_name ? shortName(r.display_name) : null);
}

/** Været akkurat nå på brukerens posisjon, eller null hvis posisjon mangler eller met.no ikke svarer */
export async function conditionsNow(userId: string) {
  const [s] = await db.select({ lat: userSettings.latitude, lon: userSettings.longitude }).from(userSettings).where(eq(userSettings.userId, userId));
  if (s?.lat == null || s?.lon == null) return null;
  try {
    return conditionsAt(await fetchMet(Number(s.lat), Number(s.lon)));
  } catch {
    return null;
  }
}
