import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { locations, plants, schedules, zones } from '../db/schema';
import { heatStatus, measuredHumidity } from '../lib/climateSummary';
import { resetLearning } from '../lib/care';
import { activeAdjustments, explainSchedule, userToday } from '../lib/due';
import { UUID_RE } from '../lib/validate';

// Forklaring av pleieplanen og «Nullstill læring». Montert på /plants ved siden av routes/plants.ts.

export const plantPlanRoutes = new Hono<AuthEnv>()
  .get('/:id/plan', async (c) => {
    const id = c.req.param('id');
    if (!UUID_RE.test(id)) return c.json({ error: 'Ugyldig id' }, 400);
    const userId = c.get('user').id;
    const [plant] = await db
      .select({ id: plants.id, isOutdoor: locations.isOutdoor, humidity: zones.humidity, locationId: locations.id })
      .from(plants)
      .leftJoin(zones, eq(zones.id, plants.zoneId))
      .leftJoin(locations, eq(locations.id, zones.locationId))
      .where(and(eq(plants.id, id), eq(plants.userId, userId)));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);

    const today = await userToday(userId);
    const [humidityMap, heatMap] = await Promise.all([
      plant.locationId ? measuredHumidity(userId, today, [plant.locationId]) : new Map<string, number>(),
      plant.locationId ? heatStatus(userId, today) : new Map(),
    ]);
    const place = {
      isOutdoor: plant.isOutdoor,
      humidity: plant.humidity,
      measuredHumidity: plant.locationId ? (humidityMap.get(plant.locationId) ?? null) : null,
      heat: plant.locationId ? (heatMap.get(plant.locationId) ?? null) : null,
    };
    const [rows, adjustments] = await Promise.all([
      db
        .select()
        .from(schedules)
        .where(and(eq(schedules.userId, userId), eq(schedules.plantId, id))),
      activeAdjustments(userId, today, id),
    ]);
    const plan = rows.flatMap((s) => {
      const explanation = explainSchedule(s, adjustments, today, place);
      return explanation
        ? [{ scheduleId: s.id, taskType: s.taskType, customLabel: s.customLabel, enabled: s.enabled, explanation }]
        : [];
    });
    return c.json({ today, plan });
  })
  .post('/:id/schedules/:scheduleId/reset-learning', async (c) => {
    const { id, scheduleId } = c.req.param();
    if (!UUID_RE.test(id)) return c.json({ error: 'Ugyldig id' }, 400);
    const ok = await resetLearning(c.get('user').id, id, scheduleId);
    if (!ok) return c.json({ error: 'Fant ikke planen' }, 404);
    return c.json({ learnedFactor: 1 });
  });
