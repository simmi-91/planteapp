// Import av v1-data (plants.json, tasks.json, settings.json, images/) til MySQL.
// Se docs/design-hendelser-og-logg.md («Import fra v1») for hvordan feltene oversettes.
//
// Bruk:  pnpm import:v1 [mappe] [--email=<e-post>] [--dry-run]
// Server: node --env-file=.env dist/server/import-v1.js /var/www/planteapp/data
//
// Leser bare fra v1-mappen. Alle ID-er utledes fra v1-ID-ene, så skriptet kan kjøres
// flere ganger: radene oppdateres i stedet for å dupliseres.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { eq, getTableColumns, sql } from 'drizzle-orm';
import type { MySqlTable } from 'drizzle-orm/mysql-core';
import sharp from 'sharp';
import { db, runMigrations } from '../db/client';
import { events, fertilizers, locations, photos, plants, pots, schedules, userSettings, users, zones, type TaskType } from '../db/schema';
import { env } from '../env';

// ── v1-typer (bare feltene vi bruker) ───────────────────────────────

interface V1Zone {
  id: string;
  name: string;
  description?: string;
  isRainExposed?: boolean;
  lightCondition?: 'full-sol' | 'halvskygge' | 'skygge';
  hasGrowLight?: boolean;
  hasHeatMat?: boolean;
  windowDirection?: 'N' | 'NØ' | 'Ø' | 'SØ' | 'S' | 'SV' | 'V' | 'NV';
  distanceToWindowM?: number;
  luxSummer?: number;
  luxWinter?: number;
}
interface V1Location {
  id: string;
  name: string;
  description?: string;
  isOutdoor: boolean;
  zones: V1Zone[];
  tempSummerAvg?: number;
  tempWinterAvg?: number;
}
interface V1Pot {
  id: string;
  name: string;
  sizeLiters?: number;
  zoneId?: string;
  onVacation?: boolean;
}
interface V1Fertilizer {
  id: string;
  name: string;
  type: 'granulat' | 'flytende' | 'annet';
  composition?: 'organisk' | 'mineralsk' | 'hjemmelaget';
  npkRatio?: string;
  role?: 'hovednæring' | 'biostimulant' | 'jordforbedrer' | 'supplement' | 'kalsiumkilde';
  releaseSpeed?: 'rask' | 'langsom' | 'svært langsom';
  frequency?: string;
  minIntervalWeeks?: number;
  dose?: string;
  application?: string;
  bestFor?: string[];
  avoidFor?: string[];
  warnings?: string[];
  quantityNote?: string;
  active: boolean;
}
interface V1Plan {
  wateringIntervalDays?: number;
  fertilizingIntervalDays?: number;
  mistingIntervalDays?: number;
  seasonalAdjustments?: { months: number[]; wateringIntervalDays?: number | null; fertilizingIntervalDays?: number | null }[];
}
interface V1Plant {
  id: string;
  name: string;
  commonName?: string;
  latinName?: string;
  type?: 'staude' | 'ettårig';
  status?: 'aktiv' | 'dvale';
  zoneId?: string;
  potId?: string;
  inGround?: boolean;
  potDiameterCm?: number;
  photo?: string;
  photoHistory?: { photo: string; date: string }[];
  lifecycleHistory?: { type: string; date: string; datePrecision?: 'day' | 'month'; notes?: string }[];
  geminiPlan?: V1Plan;
  createdAt: string;
  archivedAt?: string;
  notes?: string;
  onVacation?: boolean;
}
interface V1Task {
  id: string;
  plantId: string;
  type: TaskType;
  dueDate: string;
  completedAt?: string;
  snoozedUntil?: string;
  note?: string;
  fertilizerUsed?: string;
}

// ── Hjelpere ────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}`))?.split('=')[1] ?? (args.includes(`--${name}`) ? '' : undefined);
const dryRun = flag('dry-run') !== undefined;
const sourceDir = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'v1-live-data');

// Deterministisk UUID (v5-format) fra bruker + type + v1-ID, så samme kilde alltid gir samme rad
function stableId(userId: string, kind: string, v1Id: string) {
  const h = createHash('sha1').update(`planteapp-v1:${userId}:${kind}:${v1Id}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

const osloDate = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' });
const today = osloDate(new Date().toISOString());
const dec = (n: number | null | undefined) => (n == null ? null : String(n));
const lines = (a: string[] | undefined) => (a?.length ? a.join('\n') : null);
const LIGHT = { 'full-sol': 'sol', halvskygge: 'indirekte', skygge: 'skygge' } as const;
const RECURRING = ['vanning', 'gjødsling', 'sprøyting'] as const;
const PLAN_KEY = { vanning: 'wateringIntervalDays', gjødsling: 'fertilizingIntervalDays', sprøyting: 'mistingIntervalDays' } as const;
// v1-sprøyting var dusjing med vann. I v2 er sprøyting behandling (f.eks. grønnsåpe).
const v2Type = (t: TaskType): TaskType => (t === 'sprøyting' ? 'dusjing' : t);
// Arter som klarer seg i vanlig inneluft, så v1-planens dusjing slås av (samme liste som migrering 0002)
const NO_MISTING = new Set(['Hydrangea macrophylla', 'Epipremnum aureum', 'Chlorophytum comosum', 'Pilea peperomioides', "Tradescantia spathacea 'Tricolor'", 'Persea americana', 'Mentha spicata var. crispa']);

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(path.join(sourceDir, file), 'utf8')) as T;
}

// ── Kjøring ─────────────────────────────────────────────────────────

async function main() {
  if (!existsSync(path.join(sourceDir, 'plants.json'))) throw new Error(`Finner ikke plants.json i ${sourceDir}`);

  const v1Plants = await readJson<V1Plant[]>('plants.json');
  const v1Tasks = await readJson<V1Task[]>('tasks.json');
  const v1Settings = await readJson<{ locations: V1Location[]; pots: V1Pot[]; fertilizers: V1Fertilizer[]; settings: { city?: string; snoozeDefaultDays?: number; defaultFertilizerId?: string | null } }>('settings.json');

  await runMigrations(path.resolve('drizzle'));

  const email = (flag('email') || (env.ALLOWED_EMAILS.length === 1 ? env.ALLOWED_EMAILS[0] : '')).toLowerCase();
  if (!email) throw new Error('Oppgi brukeren med --email=<e-post> (ALLOWED_EMAILS har ikke nøyaktig én e-post)');
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) throw new Error(`Fant ingen bruker med e-post ${email}. Logg inn i appen én gang først.`);
  const uid = user.id;
  const sid = (kind: string, v1Id: string) => stableId(uid, kind, v1Id);

  console.log(`Importerer fra ${sourceDir} til ${email}${dryRun ? ' (prøvekjøring, ingenting lagres)' : ''}`);

  // Steder og soner
  const locationRows = v1Settings.locations.map((l, i) => ({
    id: sid('location', l.id),
    userId: uid,
    name: l.name,
    description: l.description || null,
    isOutdoor: l.isOutdoor,
    tempSummerAvg: dec(l.tempSummerAvg),
    tempWinterAvg: dec(l.tempWinterAvg),
    sortOrder: i,
  }));
  const zoneRows = v1Settings.locations.flatMap((l) =>
    l.zones.map((z, i) => ({
      id: sid('zone', z.id),
      userId: uid,
      locationId: sid('location', l.id),
      name: z.name,
      description: z.description || null,
      lightLevel: z.lightCondition ? LIGHT[z.lightCondition] : null,
      windowDirection: z.windowDirection ?? null,
      distanceToWindowCm: z.distanceToWindowM == null ? null : Math.round(z.distanceToWindowM * 100),
      luxSummer: z.luxSummer ?? null,
      luxWinter: z.luxWinter ?? null,
      isRainExposed: z.isRainExposed ?? false,
      hasGrowLight: z.hasGrowLight ?? false,
      hasHeatMat: z.hasHeatMat ?? false,
      sortOrder: i,
    })),
  );
  const zoneIds = new Set(v1Settings.locations.flatMap((l) => l.zones.map((z) => z.id)));
  const zoneRef = (id?: string) => (id && zoneIds.has(id) ? sid('zone', id) : null);

  const potRows = v1Settings.pots.map((p) => ({
    id: sid('pot', p.id),
    userId: uid,
    name: p.name,
    zoneId: zoneRef(p.zoneId),
    sizeLiters: dec(p.sizeLiters),
    onVacation: p.onVacation ?? false,
  }));
  const potIds = new Set(v1Settings.pots.map((p) => p.id));

  const fertIds = new Set(v1Settings.fertilizers.map((f) => f.id));
  const fertRef = (id?: string | null) => (id && fertIds.has(id) ? sid('fertilizer', id) : null);
  const fertilizerRows = v1Settings.fertilizers.map((f) => ({
    id: sid('fertilizer', f.id),
    userId: uid,
    name: f.name,
    type: f.type,
    composition: f.composition ?? null,
    npk: f.npkRatio || null,
    role: f.role ?? null,
    releaseSpeed: f.releaseSpeed ?? null,
    minIntervalDays: f.minIntervalWeeks == null ? null : f.minIntervalWeeks * 7,
    frequency: f.frequency || null,
    dose: f.dose || null,
    usage: f.application || null,
    bestFor: lines(f.bestFor),
    avoidFor: lines(f.avoidFor),
    warnings: lines(f.warnings),
    quantityNote: f.quantityNote || null,
    active: f.active,
  }));

  // Planter. Åpne v1-oppgaver legges ved i legacy_json, siden de ellers ikke har noe sted å bo.
  const plantIds = new Set(v1Plants.map((p) => p.id));
  const tasksByPlant = new Map<string, V1Task[]>();
  for (const t of v1Tasks) tasksByPlant.set(t.plantId, [...(tasksByPlant.get(t.plantId) ?? []), t]);
  const plantRows = v1Plants.map((p) => {
    const openTasks = (tasksByPlant.get(p.id) ?? []).filter((t) => !t.completedAt);
    return {
      id: sid('plant', p.id),
      userId: uid,
      name: p.name,
      commonName: p.commonName || null,
      latinName: p.latinName || null,
      lifespan: p.type ?? null,
      status: p.status ?? 'aktiv',
      zoneId: zoneRef(p.zoneId),
      potId: p.potId && potIds.has(p.potId) ? sid('pot', p.potId) : null,
      inGround: p.inGround ?? false,
      potDiameterCm: p.potDiameterCm ?? null,
      coverPhotoId: p.photo ? sid('photo', p.photo) : null,
      onVacation: p.onVacation ?? false,
      notes: p.notes || null,
      aiPlan: p.geminiPlan ?? null,
      legacyJson: { ...p, _v1OpenTasks: openTasks },
      archivedAt: p.archivedAt ? new Date(`${p.archivedAt.slice(0, 10)}T12:00:00Z`) : null,
      createdAt: new Date(p.createdAt),
    };
  });

  // Hendelser: fullførte oppgaver blir stell, livssyklus blir milepæler
  const skippedTasks = v1Tasks.filter((t) => !plantIds.has(t.plantId));
  const done = v1Tasks.filter((t) => t.completedAt && plantIds.has(t.plantId));
  const eventRows = [
    ...done.map((t) => ({
      id: sid('task', t.id),
      userId: uid,
      plantId: sid('plant', t.plantId),
      kind: 'stell' as const,
      type: v2Type(t.type),
      occurredOn: osloDate(t.completedAt!),
      datePrecision: 'day' as const,
      note: t.note || null,
      fertilizerId: fertRef(t.fertilizerUsed),
      source: 'import' as const,
      createdAt: new Date(t.completedAt!),
    })),
    ...v1Plants.flatMap((p) =>
      (p.lifecycleHistory ?? []).map((e, i) => ({
        id: sid('lifecycle', `${p.id}:${i}`),
        userId: uid,
        plantId: sid('plant', p.id),
        kind: 'milepæl' as const,
        type: e.type.slice(0, 40),
        occurredOn: e.date.slice(0, 10),
        datePrecision: e.datePrecision ?? ('day' as const),
        note: e.notes || null,
        fertilizerId: null,
        source: 'import' as const,
        createdAt: new Date(`${e.date.slice(0, 10)}T12:00:00Z`),
      })),
    ),
  ];

  // Pleieplan: én rad per plante og type
  const scheduleRows: (typeof schedules.$inferInsert)[] = [];
  const inferred: string[] = [];
  const disabled: string[] = [];
  for (const p of v1Plants) {
    const tasks = tasksByPlant.get(p.id) ?? [];
    const open = tasks.filter((t) => !t.completedAt);
    const plan = p.geminiPlan;
    const activeSnooze = (type: TaskType) => {
      const s = open.filter((t) => t.type === type && t.snoozedUntil && t.snoozedUntil >= today).map((t) => t.snoozedUntil!);
      return s.sort()[0] ?? null;
    };

    for (const type of RECURRING) {
      let interval = plan?.[PLAN_KEY[type]] ?? null;
      if (!interval && open.some((t) => t.type === type)) {
        // Ingen plan, men v1 hadde oppgaven: bruk avstanden v1 selv brukte (siste fullføring → åpen frist)
        const last = tasks.filter((t) => t.type === type && t.completedAt).map((t) => osloDate(t.completedAt!)).sort().at(-1);
        const due = open.filter((t) => t.type === type).map((t) => t.dueDate).sort()[0];
        const gap = last && due ? daysBetween(last, due) : 0;
        interval = gap > 0 ? gap : 7;
        inferred.push(`${p.name} (${type}: ${interval} d)`);
      }
      if (!interval) continue;

      // En aktiv plante uten åpen v1-oppgave av typen hadde den slått av
      const enabled =
        (!!p.archivedAt || p.status === 'dvale' || open.some((t) => t.type === type)) &&
        !(type === 'sprøyting' && NO_MISTING.has(p.latinName ?? ''));
      if (!enabled) disabled.push(`${p.name} (${type})`);

      const seasonal =
        type === 'sprøyting'
          ? null
          : (plan?.seasonalAdjustments ?? [])
              .map((s) => ({ months: s.months, intervalDays: type === 'vanning' ? s.wateringIntervalDays : s.fertilizingIntervalDays }))
              .filter((s): s is { months: number[]; intervalDays: number } => s.intervalDays != null);

      scheduleRows.push({
        id: sid('schedule', `${p.id}:${type}`),
        userId: uid,
        plantId: sid('plant', p.id),
        taskType: v2Type(type),
        customLabel: '',
        intervalDays: interval,
        seasonalIntervals: seasonal?.length ? seasonal : null,
        snoozedUntil: activeSnooze(type),
        enabled,
      });
    }

    // Engangsoppgaver: tidligste åpne dato blir neste forfall (resten ligger i legacy_json og ai_plan).
    // Beskjæring er ikke en oppgave i v2, bare noe som kan logges.
    for (const type of ['ompotting', 'hypping', 'vekk-opp'] as const) {
      const dates = open.filter((t) => t.type === type).map((t) => t.dueDate).sort();
      if (!dates.length) continue;
      scheduleRows.push({
        id: sid('schedule', `${p.id}:${type}`),
        userId: uid,
        plantId: sid('plant', p.id),
        taskType: type,
        customLabel: '',
        dueOn: dates[0],
        snoozedUntil: activeSnooze(type),
        enabled: true,
      });
    }
  }

  // Bilder: plant.photo og photoHistory, koblet til en hendelse samme dag hvis den finnes
  const imageDir = path.join(sourceDir, 'images');
  const imageFiles = new Set(existsSync(imageDir) ? await readdir(imageDir) : []);
  const missingImages: string[] = [];
  const photoSources = v1Plants.flatMap((p) => {
    const refs = new Map<string, string | undefined>();
    for (const h of p.photoHistory ?? []) refs.set(h.photo, h.date);
    if (p.photo && !refs.has(p.photo)) refs.set(p.photo, undefined);
    return [...refs].map(([ref, date]) => {
      const file = path.basename(ref);
      // v1-filnavn slutter på opplastingstidspunkt i ms: <plante-id>-<ms>.webp
      const ms = Number(file.match(/-(\d{13})\.\w+$/)?.[1]);
      return { plant: p, ref, file, takenOn: date?.slice(0, 10) ?? (ms ? osloDate(new Date(ms).toISOString()) : osloDate(p.createdAt)) };
    });
  });

  const outDir = path.resolve(env.IMAGE_DIR);
  if (!dryRun) await mkdir(outDir, { recursive: true });
  const photoRows: (typeof photos.$inferInsert)[] = [];
  for (const s of photoSources) {
    if (!imageFiles.has(s.file)) {
      missingImages.push(s.file);
      continue;
    }
    const id = sid('photo', s.ref);
    const meta = await sharp(path.join(imageDir, s.file)).metadata();
    const rotated = (meta.orientation ?? 1) >= 5;
    if (!dryRun) {
      for (const size of [128, 512, 1600]) {
        const out = path.join(outDir, `${id}-${size}.webp`);
        if (existsSync(out)) continue;
        await sharp(path.join(imageDir, s.file)).rotate().resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(out);
      }
    }
    const plantId = sid('plant', s.plant.id);
    const sameDay = eventRows.filter((e) => e.plantId === plantId && e.occurredOn === s.takenOn).sort((a, b) => (a.kind === 'milepæl' ? -1 : 0) - (b.kind === 'milepæl' ? -1 : 0));
    photoRows.push({
      id,
      userId: uid,
      plantId,
      eventId: sameDay[0]?.id ?? null,
      takenOn: s.takenOn,
      fileBase: id,
      width: rotated ? meta.height : meta.width,
      height: rotated ? meta.width : meta.height,
    });
  }
  // Forsidebilde som mangler fil peker ikke på noe
  const photoIds = new Set(photoRows.map((r) => r.id));
  for (const r of plantRows) if (r.coverPhotoId && !photoIds.has(r.coverPhotoId)) r.coverPhotoId = null;

  // Skriv alt i én transaksjon. Prøvekjøring ruller tilbake til slutt.
  class DryRun extends Error {}
  try {
    await db.transaction(async (tx) => {
      // keep: kolonner som ikke overskrives når raden finnes fra før
      const upsert = async (table: MySqlTable, rows: Record<string, unknown>[], keep: string[] = []) => {
        const cols = getTableColumns(table);
        for (let i = 0; i < rows.length; i += 200) {
          const chunk = rows.slice(i, i + 200);
          const set = Object.fromEntries(
            Object.keys(chunk[0])
              .filter((k) => k !== 'id' && !keep.includes(k))
              .map((k) => [k, sql.raw(`values(\`${cols[k].name}\`)`)]),
          );
          await tx.insert(table).values(chunk as never).onDuplicateKeyUpdate({ set: set as never });
        }
      };
      await upsert(locations, locationRows);
      await upsert(zones, zoneRows);
      await upsert(pots, potRows);
      await upsert(fertilizers, fertilizerRows);
      await upsert(plants, plantRows);
      await upsert(events, eventRows);
      await upsert(photos, photoRows);
      // Det v2 har lært, utsatt eller slått av selv, skal ikke overskrives ved ny kjøring
      const normalized = scheduleRows.map((r) => ({ intervalDays: null, seasonalIntervals: null, dueOn: null, snoozedUntil: null, ...r }));
      await upsert(schedules, normalized, ['learnedFactor', 'snoozedUntil', 'enabled']);
      await tx
        .update(userSettings)
        .set({
          city: v1Settings.settings.city || null,
          defaultSnoozeDays: v1Settings.settings.snoozeDefaultDays ?? 2,
          defaultFertilizerId: fertRef(v1Settings.settings.defaultFertilizerId),
        })
        .where(eq(userSettings.userId, uid));
      if (dryRun) throw new DryRun();
    });
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
  }

  const stell = eventRows.filter((e) => e.kind === 'stell').length;
  console.log(`
Steder:      ${locationRows.length} (${zoneRows.length} soner)
Potter:      ${potRows.length}
Gjødsel:     ${fertilizerRows.length}
Planter:     ${plantRows.length} (${plantRows.filter((p) => p.archivedAt).length} arkivert)
Hendelser:   ${eventRows.length} (${stell} stell, ${eventRows.length - stell} milepæler)
Pleieplaner: ${scheduleRows.length}
Bilder:      ${photoRows.length}`);
  if (inferred.length) console.log(`\nIntervall anslått fra loggen (ingen AI-plan): ${inferred.join(', ')}`);
  if (disabled.length) console.log(`Slått av (ingen åpen oppgave i v1): ${disabled.join(', ')}`);
  if (skippedTasks.length) console.log(`Hoppet over ${skippedTasks.length} oppgave(r) for planter som ikke finnes`);
  if (missingImages.length) console.log(`Mangler bildefil: ${missingImages.join(', ')}`);
  console.log(dryRun ? '\nPrøvekjøring ferdig. Ingenting er lagret.' : `\nFerdig. Bilder ligger i ${outDir}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
