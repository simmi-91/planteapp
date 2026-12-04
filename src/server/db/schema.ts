import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  datetime,
  decimal,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTableCreator,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

// Se docs/design-hendelser-og-logg.md for tankene bak modellen:
// én hendelseslogg (events) + pleieplan per oppgavetype (schedules). Ingen forhåndsopprettede oppgaverader.

// prodbase deles med andre apper, så alle tabeller får prefiks (som giftlog_ og wish_)
export const TABLE_PREFIX = 'planteapp_';
export const MIGRATIONS_TABLE = '__drizzle_migrations_planteapp';
const mysqlTable = mysqlTableCreator((name) => `${TABLE_PREFIX}${name}`);

const id = () => varchar('id', { length: 36 }).primaryKey();
const userId = () => varchar('user_id', { length: 36 }).notNull().references(() => users.id, { onDelete: 'cascade' });
const createdAt = () => datetime('created_at').notNull().default(sql`CURRENT_TIMESTAMP`);

export const TASK_TYPES = [
  'vanning',
  'gjødsling',
  'ompotting',
  'hypping',
  // Dusjing = vann på bladene. Sprøyting er reservert for behandling (f.eks. grønnsåpe).
  'dusjing',
  'sprøyting',
  'beskjæring',
  'rotering',
  'rengjøring',
  'vekk-opp',
  'egen',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const LIGHT_LEVELS = ['mørkt', 'skygge', 'indirekte', 'sol'] as const;

// ── Bruker og innlogging ─────────────────────────────────────────────

export const users = mysqlTable('users', {
  id: id(),
  googleSub: varchar('google_sub', { length: 64 }).unique(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }),
  avatarUrl: varchar('avatar_url', { length: 1024 }),
  createdAt: createdAt(),
});

export const sessions = mysqlTable('sessions', {
  // sha256 av session-token; selve tokenet ligger bare i cookien
  id: varchar('id', { length: 64 }).primaryKey(),
  userId: userId(),
  expiresAt: datetime('expires_at').notNull(),
});

export const userSettings = mysqlTable('user_settings', {
  userId: varchar('user_id', { length: 36 }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  handedness: mysqlEnum('handedness', ['left', 'right']).notNull().default('right'),
  city: varchar('city', { length: 120 }),
  latitude: decimal('latitude', { precision: 8, scale: 5 }),
  longitude: decimal('longitude', { precision: 8, scale: 5 }),
  timezone: varchar('timezone', { length: 64 }).notNull().default('Europe/Oslo'),
  notifyTime: varchar('notify_time', { length: 5 }).notNull().default('08:00'),
  defaultSnoozeDays: int('default_snooze_days').notNull().default(2),
  defaultFertilizerId: varchar('default_fertilizer_id', { length: 36 }),
  // Dato (i brukerens tidssone) da dagens samlevarsel ble sendt, så omstart ikke gir dobbel push
  lastNotifiedOn: date('last_notified_on', { mode: 'string' }),
  // Borte-perioden (inkludert begge dager): ingen vanning, gjødsling eller dusjing på I dag, og ingen daglig push
  awayFrom: date('away_from', { mode: 'string' }),
  awayUntil: date('away_until', { mode: 'string' }),
});

// ── Steder ──────────────────────────────────────────────────────────

export const locations = mysqlTable('locations', {
  id: id(),
  userId: userId(),
  name: varchar('name', { length: 120 }).notNull(),
  description: text('description'),
  isOutdoor: boolean('is_outdoor').notNull().default(false),
  tempSummerAvg: decimal('temp_summer_avg', { precision: 4, scale: 1 }),
  tempWinterAvg: decimal('temp_winter_avg', { precision: 4, scale: 1 }),
  // Netatmo-modulen som måler stedet (MAC-adresser). device = hovedstasjonen modulen hører til.
  netatmoModuleId: varchar('netatmo_module_id', { length: 20 }),
  netatmoDeviceId: varchar('netatmo_device_id', { length: 20 }),
  sortOrder: int('sort_order').notNull().default(0),
  createdAt: createdAt(),
});

export const zones = mysqlTable('zones', {
  id: id(),
  userId: userId(),
  locationId: varchar('location_id', { length: 36 }).notNull().references(() => locations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 120 }).notNull(),
  description: text('description'),
  lightLevel: mysqlEnum('light_level', LIGHT_LEVELS),
  windowDirection: mysqlEnum('window_direction', ['N', 'NØ', 'Ø', 'SØ', 'S', 'SV', 'V', 'NV']),
  distanceToWindowCm: int('distance_to_window_cm'),
  luxSummer: int('lux_summer'),
  luxWinter: int('lux_winter'),
  humidity: mysqlEnum('humidity', ['lav', 'normal', 'høy']),
  isRainExposed: boolean('is_rain_exposed').notNull().default(false),
  hasGrowLight: boolean('has_grow_light').notNull().default(false),
  growLightHours: int('grow_light_hours'),
  hasHeatMat: boolean('has_heat_mat').notNull().default(false),
  nearHeatSource: boolean('near_heat_source').notNull().default(false),
  sortOrder: int('sort_order').notNull().default(0),
});

// Lysmålinger med kamera: én rad per måling, så sonens lysverdi kan bygges på flere målinger over tid og vær
export const lightReadings = mysqlTable(
  'light_readings',
  {
    id: id(),
    userId: userId(),
    zoneId: varchar('zone_id', { length: 36 }).notNull().references(() => zones.id, { onDelete: 'cascade' }),
    measuredAt: datetime('measured_at').notNull(),
    lux: int('lux').notNull(),
    lightLevel: mysqlEnum('light_level', LIGHT_LEVELS).notNull(),
    // exposure = lukkertid og ISO låst (bedre); luma = bare bildets lysstyrke (grovt)
    method: mysqlEnum('method', ['exposure', 'luma']).notNull(),
    // Været da målingen ble gjort (met.no), hvis posisjon er satt
    cloudCover: int('cloud_cover'),
    weatherSymbol: varchar('weather_symbol', { length: 40 }),
    createdAt: createdAt(),
  },
  (t) => [index('light_readings_zone_idx').on(t.zoneId, t.measuredAt)],
);

export const pots = mysqlTable('pots', {
  id: id(),
  userId: userId(),
  name: varchar('name', { length: 120 }).notNull(),
  zoneId: varchar('zone_id', { length: 36 }).references(() => zones.id, { onDelete: 'set null' }),
  sizeLiters: decimal('size_liters', { precision: 6, scale: 1 }),
  diameterCm: int('diameter_cm'),
  material: mysqlEnum('material', ['plast', 'terrakotta', 'keramikk', 'tre', 'stoff', 'metall', 'glass', 'annet']),
  hasDrainage: boolean('has_drainage'),
  onVacation: boolean('on_vacation').notNull().default(false),
});

// ── Gjødsel ─────────────────────────────────────────────────────────

export const fertilizers = mysqlTable('fertilizers', {
  id: id(),
  userId: userId(),
  name: varchar('name', { length: 160 }).notNull(),
  type: mysqlEnum('type', ['granulat', 'flytende', 'annet']).notNull(),
  composition: mysqlEnum('composition', ['organisk', 'mineralsk', 'hjemmelaget']),
  npk: varchar('npk', { length: 40 }),
  role: mysqlEnum('role', ['hovednæring', 'biostimulant', 'jordforbedrer', 'supplement', 'kalsiumkilde']),
  releaseSpeed: mysqlEnum('release_speed', ['rask', 'langsom', 'svært langsom']),
  minIntervalDays: int('min_interval_days'),
  frequency: text('frequency'),
  dose: text('dose'),
  usage: text('usage'),
  bestFor: text('best_for'),
  avoidFor: text('avoid_for'),
  warnings: text('warnings'),
  quantityNote: text('quantity_note'),
  active: boolean('active').notNull().default(true),
});

// ── Planter ─────────────────────────────────────────────────────────

export const plants = mysqlTable(
  'plants',
  {
    id: id(),
    userId: userId(),
    name: varchar('name', { length: 160 }).notNull(),
    commonName: varchar('common_name', { length: 160 }),
    latinName: varchar('latin_name', { length: 160 }),
    lifespan: mysqlEnum('lifespan', ['staude', 'ettårig']),
    status: mysqlEnum('status', ['aktiv', 'dvale']).notNull().default('aktiv'),
    wakeUpOn: date('wake_up_on', { mode: 'string' }),
    zoneId: varchar('zone_id', { length: 36 }).references(() => zones.id, { onDelete: 'set null' }),
    potId: varchar('pot_id', { length: 36 }).references(() => pots.id, { onDelete: 'set null' }),
    inGround: boolean('in_ground').notNull().default(false),
    // Pottefelt brukes når planten ikke deler potte (potId er null)
    potDiameterCm: int('pot_diameter_cm'),
    potMaterial: varchar('pot_material', { length: 20 }),
    hasDrainage: boolean('has_drainage'),
    soil: varchar('soil', { length: 40 }),
    coverPhotoId: varchar('cover_photo_id', { length: 36 }),
    onVacation: boolean('on_vacation').notNull().default(false),
    notes: text('notes'),
    aiPlan: json('ai_plan'),
    // Originalt v1-objekt, så ingenting går tapt ved import
    legacyJson: json('legacy_json'),
    archivedAt: datetime('archived_at'),
    archiveNote: text('archive_note'),
    createdAt: createdAt(),
    updatedAt: datetime('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`).$onUpdate(() => new Date()),
  },
  (t) => [index('plants_user_idx').on(t.userId, t.archivedAt)],
);

// Én rad per plante og oppgavetype. Neste forfall = siste event av typen + intervall.
export const schedules = mysqlTable(
  'schedules',
  {
    id: id(),
    userId: userId(),
    plantId: varchar('plant_id', { length: 36 }).notNull().references(() => plants.id, { onDelete: 'cascade' }),
    taskType: mysqlEnum('task_type', TASK_TYPES).notNull(),
    customLabel: varchar('custom_label', { length: 80 }).notNull().default(''),
    intervalDays: int('interval_days'),
    // Sesongvariasjon fra plan: [{ months: [11,12,1], intervalDays: 14 }]
    seasonalIntervals: json('seasonal_intervals'),
    // Engangsoppgaver (ompotting, hypping …) har fast dato i stedet for intervall
    dueOn: date('due_on', { mode: 'string' }),
    learnedFactor: decimal('learned_factor', { precision: 4, scale: 2 }).notNull().default('1.00'),
    snoozedUntil: date('snoozed_until', { mode: 'string' }),
    enabled: boolean('enabled').notNull().default(true),
    // «Behold planen» på forslaget om å slå av: bare overhopp etter denne datoen teller
    skipNoticeFrom: date('skip_notice_from', { mode: 'string' }),
  },
  (t) => [uniqueIndex('schedules_plant_type_uq').on(t.plantId, t.taskType, t.customLabel)],
);

// Midlertidige justeringer etter store inngrep (ompotting, nedklipping, flytting inn …)
export const tempAdjustments = mysqlTable('temp_adjustments', {
  id: id(),
  userId: userId(),
  plantId: varchar('plant_id', { length: 36 }).notNull().references(() => plants.id, { onDelete: 'cascade' }),
  eventId: varchar('event_id', { length: 36 }),
  taskType: mysqlEnum('task_type', TASK_TYPES).notNull(),
  // 0 = pause, >1 = sjeldnere, <1 = oftere
  factor: decimal('factor', { precision: 4, scale: 2 }).notNull(),
  reason: varchar('reason', { length: 255 }).notNull(),
  endsOn: date('ends_on', { mode: 'string' }).notNull(),
});

// ── Hendelseslogg ───────────────────────────────────────────────────

export const events = mysqlTable(
  'events',
  {
    id: id(),
    userId: userId(),
    plantId: varchar('plant_id', { length: 36 }).notNull().references(() => plants.id, { onDelete: 'cascade' }),
    kind: mysqlEnum('kind', ['stell', 'milepæl']).notNull(),
    // stell: en TaskType. milepæl: 'ompottet', 'flyttet', 'tatt-inn', 'plantet-ut', … eller egen
    type: varchar('type', { length: 40 }).notNull(),
    // Milepæl med flere handlinger, f.eks. ['gravd-opp', 'beskåret', 'plantet-i-potte', 'flyttet-inn']
    actions: json('actions').$type<string[]>(),
    // Hopp over teller som stell for neste frist, men skal ikke se ut som utført i loggen
    outcome: mysqlEnum('outcome', ['utført', 'hoppet-over']).notNull().default('utført'),
    occurredOn: date('occurred_on', { mode: 'string' }).notNull(),
    datePrecision: mysqlEnum('date_precision', ['day', 'month']).notNull().default('day'),
    note: text('note'),
    fertilizerId: varchar('fertilizer_id', { length: 36 }),
    soilWasDry: boolean('soil_was_dry'),
    // Før/etter for felt som ble endret: { zoneId: { from, to }, potId: { from, to }, … }
    changes: json('changes').$type<Record<string, { from: unknown; to: unknown }>>(),
    source: mysqlEnum('source', ['app', 'push', 'import']).notNull().default('app'),
    createdAt: createdAt(),
  },
  (t) => [index('events_plant_type_idx').on(t.plantId, t.type, t.occurredOn), index('events_user_date_idx').on(t.userId, t.occurredOn)],
);

export const photos = mysqlTable(
  'photos',
  {
    id: id(),
    userId: userId(),
    plantId: varchar('plant_id', { length: 36 }).notNull().references(() => plants.id, { onDelete: 'cascade' }),
    eventId: varchar('event_id', { length: 36 }),
    takenOn: date('taken_on', { mode: 'string' }).notNull(),
    // Filnavn uten størrelse; varianter ligger som <base>-128.webp, -512.webp, -1600.webp
    fileBase: varchar('file_base', { length: 120 }).notNull(),
    width: int('width'),
    height: int('height'),
    createdAt: createdAt(),
  },
  (t) => [index('photos_plant_idx').on(t.plantId, t.takenOn)],
);

// ── Netatmo ─────────────────────────────────────────────────────────

// Én tilkobling per bruker. Tokenene er kryptert med NETATMO_ENC_KEY og sendes aldri til nettleseren.
// Netatmo gir ny refresh-token ved hver fornyelse, så den lagres med en gang.
export const netatmoAccounts = mysqlTable('netatmo_accounts', {
  userId: varchar('user_id', { length: 36 }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  accessTokenEnc: text('access_token_enc').notNull(),
  refreshTokenEnc: text('refresh_token_enc').notNull(),
  expiresAt: datetime('expires_at').notNull(),
  scope: varchar('scope', { length: 255 }),
  connectedAt: datetime('connected_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  lastSyncAt: datetime('last_sync_at'),
  lastError: text('last_error'),
});

// Daglige klimaverdier per sted (fra Netatmo). Én rad per sted og dato.
export const climateDaily = mysqlTable(
  'climate_daily',
  {
    id: id(),
    userId: userId(),
    locationId: varchar('location_id', { length: 36 }).notNull().references(() => locations.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    tempMin: decimal('temp_min', { precision: 4, scale: 1 }),
    tempMax: decimal('temp_max', { precision: 4, scale: 1 }),
    tempAvg: decimal('temp_avg', { precision: 4, scale: 1 }),
    humidityMin: int('humidity_min'),
    humidityMax: int('humidity_max'),
    humidityAvg: int('humidity_avg'),
    source: mysqlEnum('source', ['netatmo']).notNull().default('netatmo'),
    updatedAt: datetime('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`).$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex('climate_daily_location_date_uq').on(t.locationId, t.date)],
);

// Meldt frost (met.no) per natt, så frostvarselet vet om det har vært kaldt også uten Netatmo
export const frostForecasts = mysqlTable(
  'frost_forecasts',
  {
    id: id(),
    userId: userId(),
    date: date('date', { mode: 'string' }).notNull(),
    minTemp: int('min_temp').notNull(),
  },
  (t) => [uniqueIndex('frost_forecasts_user_date_uq').on(t.userId, t.date)],
);

// «Ikke ennå» på forslag om dvale, arkivering og oppvåkning: skjult til datoen `until`
export const suggestionDismissals = mysqlTable(
  'suggestion_dismissals',
  {
    id: id(),
    userId: userId(),
    plantId: varchar('plant_id', { length: 36 }).notNull().references(() => plants.id, { onDelete: 'cascade' }),
    kind: mysqlEnum('kind', ['dvale', 'arkiver', 'vekk']).notNull(),
    until: date('until', { mode: 'string' }).notNull(),
  },
  (t) => [uniqueIndex('suggestion_dismissals_plant_kind_uq').on(t.plantId, t.kind)],
);

// ── Push ────────────────────────────────────────────────────────────

export const pushSubscriptions = mysqlTable('push_subscriptions', {
  id: id(),
  userId: userId(),
  endpointHash: varchar('endpoint_hash', { length: 64 }).notNull().unique(),
  endpoint: text('endpoint').notNull(),
  p256dh: varchar('p256dh', { length: 255 }).notNull(),
  auth: varchar('auth', { length: 255 }).notNull(),
  createdAt: createdAt(),
  lastSuccessAt: datetime('last_success_at'),
});
