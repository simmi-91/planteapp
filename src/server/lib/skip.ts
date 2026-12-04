import { and, eq, gte, inArray, isNull, ne } from 'drizzle-orm';
import { db } from '../db/client';
import { events, plants, schedules } from '../db/schema';
import { addDays } from './due';
import { SKIP, skipSuggestions } from './skipCore';

/** Planer som er hoppet over de siste gangene (se skipCore.ts). Planter i dvale eller arkivert er unntatt. */
export async function skipSuggestionsFor(userId: string, today: string) {
  const [candidates, recent] = await Promise.all([
    db
      .select({
        scheduleId: schedules.id,
        plantId: plants.id,
        plantName: plants.name,
        taskType: schedules.taskType,
        noticeFrom: schedules.skipNoticeFrom,
      })
      .from(schedules)
      .innerJoin(plants, eq(plants.id, schedules.plantId))
      .where(
        and(
          eq(schedules.userId, userId),
          eq(schedules.enabled, true),
          inArray(schedules.taskType, SKIP.types),
          isNull(plants.archivedAt),
          ne(plants.status, 'dvale'),
        ),
      ),
    db
      .select({ plantId: events.plantId, type: events.type, outcome: events.outcome, occurredOn: events.occurredOn })
      .from(events)
      .where(and(eq(events.userId, userId), eq(events.kind, 'stell'), inArray(events.type, SKIP.types), gte(events.occurredOn, addDays(today, -365)))),
  ]);
  return skipSuggestions(candidates, recent);
}
