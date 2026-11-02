// Målt temperatur på ute-steder (Netatmo). Ren modul: henting sendes inn, så alt kan testes uten db og nettverk.
import { NetatmoError, type NetatmoModule } from './netatmoCore';

export type MeasuredPlace = {
  locationId: string;
  name: string;
  temperature: number | null;
  minTempToday: number | null;
  measuredAt: string | null;
};

export type OutdoorLocation = { id: string; name: string; netatmoModuleId: string };

/** Ute-steder med en modul som svarer. Moduler som mangler i svaret hoppes over. */
export function buildMeasured(locs: OutdoorLocation[], modules: NetatmoModule[]): MeasuredPlace[] {
  const out: MeasuredPlace[] = [];
  for (const l of locs) {
    const m = modules.find((x) => x.moduleId === l.netatmoModuleId.toLowerCase());
    if (!m || (m.temperature == null && m.minTempToday == null)) continue;
    out.push({ locationId: l.id, name: l.name, temperature: m.temperature, minTempToday: m.minTempToday, measuredAt: m.measuredAt });
  }
  return out;
}

export type MeasuredDeps = {
  /** Brukerens ute-steder med modul */
  locations(userId: string): Promise<OutdoorLocation[]>;
  modules(userId: string): Promise<NetatmoModule[]>;
  now?: () => number;
};

export const MEASURED_TTL_MS = 10 * 60_000;

/** Målte ute-steder, bufret 10 min per bruker. Tom liste uten tilkobling eller ved feil; kaster aldri. */
export function createMeasured(deps: MeasuredDeps) {
  const now = deps.now ?? Date.now;
  const cache = new Map<string, { at: number; places: MeasuredPlace[] }>();
  return {
    async places(userId: string): Promise<MeasuredPlace[]> {
      const hit = cache.get(userId);
      if (hit && now() - hit.at < MEASURED_TTL_MS) return hit.places;
      try {
        const locs = await deps.locations(userId);
        const places = locs.length ? buildMeasured(locs, await deps.modules(userId)) : [];
        cache.set(userId, { at: now(), places });
        return places;
      } catch (e) {
        // Ikke tilkoblet (409) er normalt; andre feil er midlertidige og bufres ikke
        if (!(e instanceof NetatmoError && e.status === 409)) console.warn('Målt temperatur utilgjengelig:', e instanceof Error ? e.message : e);
        return [];
      }
    },
    clear: () => cache.clear(),
  };
}

const fmt = (n: number) => String(n).replace('-', '−');

/** «Balkongen målte −2 °C i natt», for ute-steder med laveste i natt på 0 °C eller lavere. Null uten frost. */
export function measuredFrostLine(places: MeasuredPlace[]): string | null {
  const cold = places.filter((p) => p.minTempToday != null && p.minTempToday <= 0).sort((a, b) => a.minTempToday! - b.minTempToday!);
  if (!cold.length) return null;
  return cold.map((p) => `${p.name} målte ${fmt(Math.round(p.minTempToday!) || 0)} °C i natt`).join('\n');
}
