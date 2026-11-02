import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from '../db/client';
import { locations } from '../db/schema';
import { createMeasured, measuredFrostLine } from './measuredCore';
import { netatmoModules } from './netatmo';

export * from './measuredCore';

const measured = createMeasured({
  async locations(userId) {
    const rows = await db
      .select({ id: locations.id, name: locations.name, netatmoModuleId: locations.netatmoModuleId })
      .from(locations)
      .where(and(eq(locations.userId, userId), eq(locations.isOutdoor, true), isNotNull(locations.netatmoModuleId)));
    return rows.flatMap((r) => (r.netatmoModuleId ? [{ id: r.id, name: r.name, netatmoModuleId: r.netatmoModuleId }] : []));
  },
  modules: netatmoModules,
});

export const measuredPlaces = measured.places;

/** Frostlinje fra målte verdier til det daglige varselet. Aldri en grunn til å miste varselet. */
export const measuredFrostFor = (userId: string) => measuredPlaces(userId).then(measuredFrostLine).catch(() => null);
