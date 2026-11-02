import { and, eq, gt, gte, inArray, isNull, lt } from 'drizzle-orm';
import { db } from '../db/client';
import { climateDaily, locations, plants, suggestionDismissals, zones } from '../db/schema';
import { suggestDormancy, windowStart, type ClimateDay, type DormancySuggestion } from './dormancyCore';

/** Forslag om dvale, arkivering og oppvåkning for brukerens planter ute. Avviste («Ikke ennå») er filtrert bort. */
export async function dormancySuggestions(userId: string, today: string): Promise<DormancySuggestion[]> {
  const rows = await db
    .select({
      id: plants.id,
      name: plants.name,
      lifespan: plants.lifespan,
      status: plants.status,
      wakeUpOn: plants.wakeUpOn,
      locationId: locations.id,
      locationName: locations.name,
    })
    .from(plants)
    .innerJoin(zones, eq(zones.id, plants.zoneId))
    .innerJoin(locations, eq(locations.id, zones.locationId))
    .where(and(eq(plants.userId, userId), isNull(plants.archivedAt), eq(locations.isOutdoor, true)));
  if (!rows.length) return [];

  const locationIds = [...new Set(rows.map((r) => r.locationId))];
  const [clim, dismissed] = await Promise.all([
    db
      .select({ locationId: climateDaily.locationId, date: climateDaily.date, tempAvg: climateDaily.tempAvg, tempMin: climateDaily.tempMin })
      .from(climateDaily)
      .where(
        and(
          eq(climateDaily.userId, userId),
          inArray(climateDaily.locationId, locationIds),
          gte(climateDaily.date, windowStart(today)),
          lt(climateDaily.date, today),
        ),
      ),
    db
      .select({ plantId: suggestionDismissals.plantId, kind: suggestionDismissals.kind })
      .from(suggestionDismissals)
      .where(and(eq(suggestionDismissals.userId, userId), gt(suggestionDismissals.until, today))),
  ]);

  const byLocation = new Map<string, ClimateDay[]>();
  for (const r of clim) {
    const day = { date: r.date, tempAvg: r.tempAvg == null ? null : Number(r.tempAvg), tempMin: r.tempMin == null ? null : Number(r.tempMin) };
    byLocation.set(r.locationId, [...(byLocation.get(r.locationId) ?? []), day]);
  }
  const hidden = new Set(dismissed.map((d) => `${d.plantId}:${d.kind}`));
  return suggestDormancy(rows, byLocation, today).filter((s) => !hidden.has(`${s.plantId}:${s.kind}`));
}
