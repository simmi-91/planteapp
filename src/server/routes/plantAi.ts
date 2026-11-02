import { and, count, desc, eq, gte } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { db } from '../db/client';
import { events, fertilizers, locations, plants, pots, userSettings, zones } from '../db/schema';
import { aiPlanSchema, buildPrompt, cleanPlan, PLAN_TASKS, planDiff, SYSTEM_PROMPT, type PromptInput } from '../lib/aiPlan';
import { applyAiPlan, currentPlan, currentRows } from '../lib/aiPlanStore';
import type { ClimateSummary } from '../lib/climateCore';
import { climateSummary } from '../lib/climateSummary';
import { activeAdjustments, addDays, userToday } from '../lib/due';
import { geminiJson, GeminiError } from '../lib/gemini';
import { idSchema, jsonBody, UUID_RE } from '../lib/validate';

// AI-pleieplan (#12). Montert på /plants.
// POST /plants/:id/ai-plan          → forslag + forskjell mot nåværende plan (lagres ikke)
// POST /plants/:id/ai-plan/apply    → tar valgte deler i bruk (forslaget sendes tilbake og valideres på nytt)
// POST /plants/ai-plan/draft        → forslag fra skjemaet for ny plante

const LOG_DAYS = 60;

/** «tatt-inn» → «tatt inn» (godt nok for prompten) */
const milestoneLabelServer = (t: string) => t.replace(/-/g, ' ');

type Zone = typeof zones.$inferSelect;
type Location = typeof locations.$inferSelect;
type Pot = typeof pots.$inferSelect;

async function placeAndPot(userId: string, zoneId: string | null, potId: string | null) {
  const [zoneRow] = zoneId
    ? await db
        .select({ zone: zones, location: locations })
        .from(zones)
        .innerJoin(locations, eq(locations.id, zones.locationId))
        .where(and(eq(zones.id, zoneId), eq(zones.userId, userId)))
    : [];
  const [pot] = potId ? await db.select().from(pots).where(and(eq(pots.id, potId), eq(pots.userId, userId))) : [];
  const shared = pot ? (await db.select({ n: count() }).from(plants).where(and(eq(plants.potId, pot.id), eq(plants.userId, userId))))[0].n : 0;
  const climate = zoneRow ? await climateSummary(userId, zoneRow.location.id, 30) : null;
  return { zone: zoneRow?.zone as Zone | undefined, location: zoneRow?.location as Location | undefined, pot: pot as Pot | undefined, shared, climate };
}

function placeInput(zone?: Zone, location?: Location, climate?: ClimateSummary | null): PromptInput['place'] {
  if (!zone && !location) return null;
  return {
    locationName: location?.name,
    isOutdoor: location?.isOutdoor,
    tempSummerAvg: location?.tempSummerAvg,
    tempWinterAvg: location?.tempWinterAvg,
    climate,
    zoneName: zone?.name,
    zoneDescription: zone?.description,
    lightLevel: zone?.lightLevel,
    windowDirection: zone?.windowDirection,
    distanceToWindowCm: zone?.distanceToWindowCm,
    luxSummer: zone?.luxSummer,
    luxWinter: zone?.luxWinter,
    humidity: zone?.humidity,
    isRainExposed: zone?.isRainExposed,
    hasGrowLight: zone?.hasGrowLight,
    growLightHours: zone?.growLightHours,
    hasHeatMat: zone?.hasHeatMat,
    nearHeatSource: zone?.nearHeatSource,
  };
}

async function common(userId: string) {
  const [[settings], ferts, today] = await Promise.all([
    db.select({ city: userSettings.city }).from(userSettings).where(eq(userSettings.userId, userId)),
    db
      .select()
      .from(fertilizers)
      .where(and(eq(fertilizers.userId, userId), eq(fertilizers.active, true))),
    userToday(userId),
  ]);
  return {
    today,
    city: settings?.city ?? null,
    fertilizers: ferts.map((f) => ({
      name: f.name,
      type: f.type,
      npk: f.npk,
      role: f.role,
      releaseSpeed: f.releaseSpeed,
      minIntervalDays: f.minIntervalDays,
      dose: f.dose,
      bestFor: f.bestFor,
      avoidFor: f.avoidFor,
      warnings: f.warnings,
    })),
  };
}

/** Siste 60 dager: antall stell per type og milepæler med notat */
async function logSummary(userId: string, plantId: string, today: string): Promise<NonNullable<PromptInput['log']>> {
  const rows = await db
    .select({ kind: events.kind, type: events.type, outcome: events.outcome, occurredOn: events.occurredOn, note: events.note, soilWasDry: events.soilWasDry })
    .from(events)
    .where(and(eq(events.userId, userId), eq(events.plantId, plantId), gte(events.occurredOn, addDays(today, -LOG_DAYS))))
    .orderBy(desc(events.occurredOn));
  const care: NonNullable<PromptInput['log']>['care'] = {};
  const soilDry = { yes: 0, no: 0 };
  const milestones: NonNullable<PromptInput['log']>['milestones'] = [];
  for (const e of rows) {
    if (e.kind === 'stell') {
      const c = (care[e.type] ??= { done: 0, skipped: 0, last: null });
      if (e.outcome === 'utført') c.done++;
      else c.skipped++;
      c.last ??= e.occurredOn;
      if (e.soilWasDry !== null) soilDry[e.soilWasDry ? 'yes' : 'no']++;
    } else if (e.type !== 'ny-plan' && milestones.length < 10) {
      // Gamle diagnoser er JSON; ta bare med begynnelsen
      milestones.push({ date: e.occurredOn, type: milestoneLabelServer(e.type), note: e.note ? e.note.slice(0, 200) : null });
    }
  }
  return { care, soilDry, milestones };
}

/** Kort tekst om milepælen som utløste ny plan */
async function triggerText(userId: string, plantId: string, reason: string | undefined) {
  if (!reason) return null;
  if (!UUID_RE.test(reason)) return reason.slice(0, 200);
  const [e] = await db
    .select({ type: events.type, occurredOn: events.occurredOn, note: events.note, actions: events.actions })
    .from(events)
    .where(and(eq(events.id, reason), eq(events.plantId, plantId), eq(events.userId, userId)));
  if (!e) return null;
  const actions = e.actions?.length ? ` (${e.actions.map(milestoneLabelServer).join(', ')})` : '';
  return `${milestoneLabelServer(e.type)} ${e.occurredOn}${actions}${e.note ? `: ${e.note.slice(0, 200)}` : ''}. Plasseringen over er den nye. Tilpass planen til de nye forholdene.`;
}

async function ask(userId: string, input: PromptInput) {
  const plan = await geminiJson(userId, [{ role: 'user', parts: [{ text: buildPrompt(input) }] }], aiPlanSchema, SYSTEM_PROMPT);
  return cleanPlan(
    plan,
    input.fertilizers.map((f) => f.name),
    input.today,
  );
}

function aiError(err: unknown) {
  if (err instanceof GeminiError) return { error: err.message, status: (err.status === 429 || err.status === 503 ? err.status : 502) as 429 | 502 | 503 };
  throw err;
}

const generateSchema = z.object({ reason: z.string().trim().max(200).optional() }).strict();
const applySchema = z.object({ proposal: aiPlanSchema, parts: z.array(z.enum(PLAN_TASKS)).max(PLAN_TASKS.length) }).strict();
const draftSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    commonName: z.string().trim().max(160).nullish(),
    latinName: z.string().trim().max(160).nullish(),
    lifespan: z.enum(['staude', 'ettårig']).nullish(),
    zoneId: idSchema.nullish(),
    potId: idSchema.nullish(),
    inGround: z.boolean().default(false),
    potDiameterCm: z.number().int().min(0).max(1000).nullish(),
    potMaterial: z.string().max(20).nullish(),
    hasDrainage: z.boolean().nullish(),
    soil: z.string().trim().max(40).nullish(),
    notes: z.string().max(10_000).nullish(),
  })
  .strict();

async function ownPlant(userId: string, id: string) {
  if (!UUID_RE.test(id)) return null;
  const [p] = await db.select().from(plants).where(and(eq(plants.id, id), eq(plants.userId, userId)));
  return p ?? null;
}

export const plantAiRoutes = new Hono<AuthEnv>()
  .post('/ai-plan/draft', async (c) => {
    const userId = c.get('user').id;
    const parsed = draftSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
    const f = parsed.data;
    const [base, place] = await Promise.all([common(userId), placeAndPot(userId, f.zoneId ?? null, f.potId ?? null)]);
    if ((f.zoneId && !place.zone) || (f.potId && !place.pot)) return c.json({ error: 'Ukjent sone eller potte' }, 400);
    try {
      const proposal = await ask(userId, {
        ...base,
        plant: { name: f.name, commonName: f.commonName, latinName: f.latinName, lifespan: f.lifespan, status: 'aktiv', notes: f.notes, soil: f.soil },
        place: placeInput(place.zone, place.location, place.climate),
        pot: place.pot
          ? { inGround: false, name: place.pot.name, material: place.pot.material, diameterCm: place.pot.diameterCm, sizeLiters: place.pot.sizeLiters, hasDrainage: place.pot.hasDrainage, sharedWith: place.shared }
          : { inGround: f.inGround, material: f.potMaterial, diameterCm: f.potDiameterCm, hasDrainage: f.hasDrainage },
        schedules: [],
        adjustments: [],
        log: null,
        previous: null,
        trigger: 'Ny plante som legges inn i appen nå.',
      });
      return c.json({ proposal });
    } catch (err) {
      const e = aiError(err);
      return c.json({ error: e.error }, e.status);
    }
  })
  .post('/:id/ai-plan', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id'));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const parsed = generateSchema.safeParse((await jsonBody(c.req)) ?? {});
    if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);

    const base = await common(userId);
    const [place, rows, adjustments, log, trigger] = await Promise.all([
      placeAndPot(userId, plant.zoneId, plant.potId),
      currentRows(db, userId, plant.id),
      activeAdjustments(userId, base.today, plant.id),
      logSummary(userId, plant.id, base.today),
      triggerText(userId, plant.id, parsed.data.reason),
    ]);
    const current = currentPlan(rows);
    try {
      const proposal = await ask(userId, {
        ...base,
        plant: { name: plant.name, commonName: plant.commonName, latinName: plant.latinName, lifespan: plant.lifespan, status: plant.status, notes: plant.notes, soil: plant.soil },
        place: placeInput(place.zone, place.location, place.climate),
        pot: place.pot
          ? { inGround: false, name: place.pot.name, material: place.pot.material, diameterCm: place.pot.diameterCm, sizeLiters: place.pot.sizeLiters, hasDrainage: place.pot.hasDrainage, sharedWith: Math.max(0, place.shared - 1) }
          : { inGround: plant.inGround, material: plant.potMaterial, diameterCm: plant.potDiameterCm, hasDrainage: plant.hasDrainage },
        schedules: [...rows.values()].map((r) => ({
          taskType: r.taskType,
          intervalDays: r.intervalDays,
          seasonalIntervals: (r.seasonalIntervals as PromptInput['schedules'][number]['seasonalIntervals']) ?? null,
          enabled: r.enabled,
          dueOn: r.dueOn,
          learnedFactor: Number(r.learnedFactor),
        })),
        adjustments: adjustments.map((a) => ({ taskType: a.taskType, factor: Number(a.factor), reason: a.reason, endsOn: a.endsOn })),
        log,
        previous: plant.aiPlan,
        trigger,
      });
      return c.json({ proposal, diff: planDiff(current, proposal) });
    } catch (err) {
      const e = aiError(err);
      return c.json({ error: e.error }, e.status);
    }
  })
  .post('/:id/ai-plan/apply', async (c) => {
    const userId = c.get('user').id;
    const plant = await ownPlant(userId, c.req.param('id'));
    if (!plant) return c.json({ error: 'Fant ikke planten' }, 404);
    const parsed = applySchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: 'Ugyldig plan' }, 400);
    const today = await userToday(userId);
    const names = (await common(userId)).fertilizers.map((f) => f.name);
    const proposal = cleanPlan(parsed.data.proposal, names, today);
    const result = await applyAiPlan(userId, plant.id, proposal, parsed.data.parts, today);
    if (!result) return c.json({ error: 'Fant ikke planten' }, 404);
    return c.json(result);
  });
