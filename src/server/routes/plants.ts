import { and, asc, desc, eq, gte, inArray, max } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { events, fertilizers, locations, photos, plants, pots, tempAdjustments, zones } from '../db/schema';
import { heatStatus, measuredHumidity } from '../lib/climateSummary';
import { plantSchedules, userToday } from '../lib/due';
import { planRestorable } from '../lib/aiPlanStore';
import { restorableFields, suggestWakeUp } from '../lib/lifecycle';
import { UUID_RE } from '../lib/validate';
import { plantEventRoutes } from './plantEvents';
import { plantStatusRoutes } from './plantStatus';

// «Sist stelt»-ikonene i listen
const LAST_DONE_TYPES = ['vanning', 'gjødsling'];

export const plantRoutes = new Hono<AuthEnv>()
  .route('/:id/events', plantEventRoutes)
  .route('/:id', plantStatusRoutes)
  .get('/', async (c) => {
    const userId = c.get('user').id;
    const [rows, last] = await Promise.all([
      db
        .select({
          id: plants.id,
          name: plants.name,
          commonName: plants.commonName,
          latinName: plants.latinName,
          status: plants.status,
          wakeUpOn: plants.wakeUpOn,
          onVacation: plants.onVacation,
          potOnVacation: pots.onVacation,
          archivedAt: plants.archivedAt,
          photoId: plants.coverPhotoId,
          zoneName: zones.name,
          locationId: locations.id,
          locationName: locations.name,
          locationSort: locations.sortOrder,
        })
        .from(plants)
        .leftJoin(zones, eq(zones.id, plants.zoneId))
        .leftJoin(locations, eq(locations.id, zones.locationId))
        .leftJoin(pots, eq(pots.id, plants.potId))
        .where(eq(plants.userId, userId)),
      // Hoppet over teller ikke som stelt her
      db
        .select({ plantId: events.plantId, type: events.type, last: max(events.occurredOn) })
        .from(events)
        .where(
          and(eq(events.userId, userId), eq(events.kind, 'stell'), eq(events.outcome, 'utført'), inArray(events.type, LAST_DONE_TYPES)),
        )
        .groupBy(events.plantId, events.type),
    ]);

    const lastDone = new Map<string, Record<string, string>>();
    for (const l of last) {
      if (l.last) lastDone.set(l.plantId, { ...lastDone.get(l.plantId), [l.type]: l.last });
    }

    const list = rows
      .map(({ potOnVacation, locationSort, ...p }) => ({
        ...p,
        onVacation: p.onVacation || !!potOnVacation,
        lastDone: lastDone.get(p.id) ?? {},
        sort: locationSort ?? Number.MAX_SAFE_INTEGER,
      }))
      .sort(
        (a, b) =>
          a.sort - b.sort ||
          (a.locationName ?? '').localeCompare(b.locationName ?? '', 'nb') ||
          a.name.localeCompare(b.name, 'nb'),
      )
      .map(({ sort: _sort, ...p }) => p);
    return c.json(list);
  })
  .get('/:id', async (c) => {
    const id = c.req.param('id');
    if (!UUID_RE.test(id)) return c.json({ error: 'Fant ikke planten' }, 404);
    const userId = c.get('user').id;

    const [row] = await db
      .select({ plant: plants, zone: zones, location: locations, pot: pots })
      .from(plants)
      .leftJoin(zones, eq(zones.id, plants.zoneId))
      .leftJoin(locations, eq(locations.id, zones.locationId))
      .leftJoin(pots, eq(pots.id, plants.potId))
      .where(and(eq(plants.id, id), eq(plants.userId, userId)));
    if (!row) return c.json({ error: 'Fant ikke planten' }, 404);
    const { plant, zone, location, pot } = row;

    const today = await userToday(userId);
    const [humidityMap, heatMap] = await Promise.all([
      location ? measuredHumidity(userId, today, [location.id]) : new Map<string, number>(),
      location ? heatStatus(userId, today) : new Map(),
    ]);
    const place = {
      isOutdoor: location?.isOutdoor ?? null,
      humidity: zone?.humidity ?? null,
      potOnVacation: pot?.onVacation ?? null,
      measuredHumidity: location ? (humidityMap.get(location.id) ?? null) : null,
      heat: location ? (heatMap.get(location.id) ?? null) : null,
    };
    const [schedules, log, gallery, adjustments] = await Promise.all([
      plantSchedules(userId, plant, place, today),
      db
        .select({
          id: events.id,
          kind: events.kind,
          type: events.type,
          actions: events.actions,
          outcome: events.outcome,
          occurredOn: events.occurredOn,
          datePrecision: events.datePrecision,
          note: events.note,
          changes: events.changes,
          fertilizerName: fertilizers.name,
          source: events.source,
        })
        .from(events)
        .leftJoin(fertilizers, and(eq(fertilizers.id, events.fertilizerId), eq(fertilizers.userId, userId)))
        .where(and(eq(events.userId, userId), eq(events.plantId, id)))
        .orderBy(desc(events.occurredOn), desc(events.createdAt)),
      db
        .select({ id: photos.id, takenOn: photos.takenOn, eventId: photos.eventId, width: photos.width, height: photos.height })
        .from(photos)
        .where(and(eq(photos.userId, userId), eq(photos.plantId, id)))
        .orderBy(desc(photos.takenOn), desc(photos.createdAt)),
      db
        .select({
          id: tempAdjustments.id,
          eventId: tempAdjustments.eventId,
          taskType: tempAdjustments.taskType,
          factor: tempAdjustments.factor,
          reason: tempAdjustments.reason,
          endsOn: tempAdjustments.endsOn,
        })
        .from(tempAdjustments)
        .where(and(eq(tempAdjustments.userId, userId), eq(tempAdjustments.plantId, id), gte(tempAdjustments.endsOn, today)))
        .orderBy(asc(tempAdjustments.endsOn)),
    ]);

    const { legacyJson: _legacy, aiPlan: _ai, userId: _user, ...rest } = plant;
    return c.json({
      today,
      plant: rest,
      // Forslag til vekk-opp-dato fra AI-planen, brukes i «Sett i dvale»
      wakeSuggestion: suggestWakeUp(plant.aiPlan, today),
      // Når AI-planen sist ble laget (knappen «Lag AI-plan» / «Lag ny plan»)
      aiPlanAt: ((plant.aiPlan as { generatedAt?: string } | null)?.generatedAt ?? null) as string | null,
      zone: zone && { id: zone.id, name: zone.name, lightLevel: zone.lightLevel, humidity: zone.humidity },
      location: location && { id: location.id, name: location.name, isOutdoor: location.isOutdoor },
      pot: pot && {
        id: pot.id,
        name: pot.name,
        sizeLiters: pot.sizeLiters,
        diameterCm: pot.diameterCm,
        material: pot.material,
        hasDrainage: pot.hasDrainage,
        onVacation: pot.onVacation,
      },
      schedules: schedules.map(({ userId: _u, plantId: _p, learnedFactor, ...s }) => ({ ...s, learnedFactor: Number(learnedFactor) })),
      // Planendringen (schedule) er intern; klienten får plantefeltene og om de kan settes tilbake
      events: log.map(({ changes, ...e }) => {
        const { schedule: _s, plan: _p, ...plantChanges } = changes ?? {};
        const restorable: string[] = restorableFields(plant, changes);
        // «Ny plan»: intervallene står i notatet; «plan» betyr at de kan settes tilbake
        if (planRestorable(schedules, plant.aiPlan, changes)) restorable.push('plan');
        return { ...e, changes: Object.keys(plantChanges).length ? plantChanges : null, restorable };
      }),
      adjustments: adjustments.map((a) => ({ ...a, factor: Number(a.factor) })),
      photos: gallery,
    });
  });
