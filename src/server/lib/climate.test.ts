// Kjør: pnpm test
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { count, eq } from 'drizzle-orm';
import { dateInZone, fetchFromDate, measureQuery, parseMeasure, seasonAverages, startOfDayUnix, type ApiFn } from './climateCore';

// Databasetestene kjøres bare når .env finnes (lokalt); uten database hoppes de over
try {
  process.loadEnvFile('.env');
} catch {}
const hasDb = !!process.env.DB_USER;
const mods = hasDb ? await Promise.all([import('../db/client'), import('../db/schema'), import('./climate')]).then(([c, s, l]) => ({ ...c, ...s, ...l })) : null;
const M = () => mods!;

const TZ = 'Europe/Oslo';

// Lagret getmeasure-svar (scale=1day), kuttet ned. Rekkefølge: min_temp, max_temp, temperature, min_hum, max_hum, humidity.
// Tidsstemplene er midnatt i Oslo: 2026-10-24 (sommertid, UTC+2), 2026-10-25 (siste døgn med sommertid), 2026-10-27 (vintertid, UTC+1).
const fixture = {
  body: {
    '1792792800': [20.1, 24.9, 22.46, 31, 48, 39.6], // 2026-10-24 00:00 Oslo
    '1792879200': [19.8, null, 22.0, 30, 47, 38], // 2026-10-25: mangler maks
    // 2026-10-26 mangler helt (hull)
    '1793055600': [null, null, null, null, null, null], // 2026-10-27 00:00 Oslo (UTC+1): alt null
    '1793142000': [18.5, 23.2, 21.04, 33, 52, 41], // 2026-10-28
  },
  status: 'ok',
  time_exec: 0.05,
  time_server: 1793200000,
};

test('parsing: verdier i rekkefølge, null beholdes, hull gir ingen rad, fuktighet rundes', () => {
  const days = parseMeasure(fixture, TZ);
  assert.deepEqual(days.map((d) => d.date), ['2026-10-24', '2026-10-25', '2026-10-27', '2026-10-28']);
  assert.deepEqual(days[0], { date: '2026-10-24', tempMin: 20.1, tempMax: 24.9, tempAvg: 22.46, humidityMin: 31, humidityMax: 48, humidityAvg: 40 });
  assert.equal(days[1].tempMax, null);
  assert.equal(days[1].tempAvg, 22);
  assert.deepEqual(Object.values(days[2]).slice(1), [null, null, null, null, null, null]);
});

test('parsing: tomt eller ugyldig svar gir ingen dager', () => {
  assert.deepEqual(parseMeasure({ body: {} }, TZ), []);
  assert.deepEqual(parseMeasure({ body: [] }, TZ), []);
  assert.deepEqual(parseMeasure(null, TZ), []);
  assert.deepEqual(parseMeasure({ body: { abc: [1, 2], '1792792800': 'x' } }, TZ), []);
});

test('dato i tidssone: rundt midnatt og sommertid', () => {
  // 2026-10-24 22:00Z = 2026-10-25 00:00 Oslo (sommertid)
  assert.equal(dateInZone(Date.parse('2026-10-24T22:00:00Z') / 1000, TZ), '2026-10-25');
  assert.equal(dateInZone(Date.parse('2026-10-24T21:59:59Z') / 1000, TZ), '2026-10-24');
  // Etter overgangen til vintertid (2026-10-25 03:00 -> 02:00): midnatt er 23:00Z
  assert.equal(dateInZone(Date.parse('2026-10-26T23:00:00Z') / 1000, TZ), '2026-10-27');
  assert.equal(dateInZone(Date.parse('2026-10-26T22:59:59Z') / 1000, TZ), '2026-10-26');
  // Annen sone
  assert.equal(dateInZone(Date.parse('2026-07-01T03:00:00Z') / 1000, 'America/New_York'), '2026-06-30');
});

test('startOfDayUnix: midnatt lokal tid, også over sommertid', () => {
  assert.equal(new Date(startOfDayUnix('2026-07-01', TZ) * 1000).toISOString(), '2026-06-30T22:00:00.000Z');
  assert.equal(new Date(startOfDayUnix('2026-01-15', TZ) * 1000).toISOString(), '2026-01-14T23:00:00.000Z');
  // Dagen sommertiden ender (25 timer lang): midnatt er fortsatt sommertid, dagen etter vintertid
  assert.equal(new Date(startOfDayUnix('2026-10-25', TZ) * 1000).toISOString(), '2026-10-24T22:00:00.000Z');
  assert.equal(new Date(startOfDayUnix('2026-10-26', TZ) * 1000).toISOString(), '2026-10-25T23:00:00.000Z');
  // Rundtur
  assert.equal(dateInZone(startOfDayUnix('2026-03-29', TZ), TZ), '2026-03-29');
});

test('date_begin: 365 dager bakover uten rader, ellers siste dato minus 2 dager', () => {
  assert.equal(fetchFromDate('2026-11-02', null), '2025-11-02');
  assert.equal(fetchFromDate('2026-11-02', '2026-11-01'), '2026-10-30');
  assert.equal(fetchFromDate('2026-03-01', '2026-03-01'), '2026-02-27');
});

test('getmeasure-forespørsel: module_id utelates for hovedstasjonen', () => {
  const module = measureQuery('70:aa', '02:bb', 100, 200);
  assert.deepEqual(module, {
    device_id: '70:aa',
    module_id: '02:bb',
    scale: '1day',
    type: 'min_temp,max_temp,temperature,min_hum,max_hum,humidity',
    date_begin: '100',
    date_end: '200',
    optimize: 'false',
    real_time: 'false',
  });
  const main = measureQuery('70:aa', '70:aa', 100, 200);
  assert.equal('module_id' in main, false);
  assert.equal(main.device_id, '70:aa');
});

const days = (from: string, n: number, t: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${from}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { date: d.toISOString().slice(0, 10), tempAvg: t };
  });

test('sesongsnitt: sommer mai–september, vinter oktober–april, krever 14 dager', () => {
  const rows = [...days('2026-06-01', 20, 20), ...days('2026-06-21', 10, 22), ...days('2026-11-01', 14, 10), ...days('2026-12-01', 14, 11)];
  assert.deepEqual(seasonAverages(rows), { summer: 20.7, winter: 10.5 });
  // grensemåneder
  assert.deepEqual(seasonAverages([...days('2026-05-01', 14, 15), ...days('2026-04-10', 14, 5)]), { summer: 15, winter: 5 });
  assert.equal(seasonAverages(days('2026-09-25', 14, 1)).summer, null); // 6 dager sep + 8 dager okt
  assert.deepEqual(seasonAverages(days('2026-09-25', 14, 1)), { summer: null, winter: null });
});

test('sesongsnitt: for lite data gir null, null-verdier telles ikke', () => {
  assert.deepEqual(seasonAverages(days('2026-06-01', 13, 20)), { summer: null, winter: null });
  const withNulls = [...days('2026-06-01', 13, 20), { date: '2026-06-20', tempAvg: null }];
  assert.equal(seasonAverages(withNulls).summer, null);
  assert.equal(seasonAverages([...withNulls, { date: '2026-06-21', tempAvg: 20 }]).summer, 20);
});

// ── syncUser mot lokal database med falsk API ───────────────────────

const rowCounts = async () => {
  const { db, locations, climateDaily } = M();
  const [l] = await db.select({ n: count() }).from(locations);
  const [c] = await db.select({ n: count() }).from(climateDaily);
  return { locations: l.n, climate: c.n };
};

const unixOf = (date: string) => startOfDayUnix(date, TZ);

test('syncUser: skriver rader, sesongsnitt, ny henting fra siste dato minus 2, hovedstasjon og feil per sted', { skip: !hasDb }, async () => {
  const { db, locations, climateDaily, users, syncUser } = M();
  const before = await rowCounts();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'elin91sim@gmail.com'));
  assert.ok(user, 'testbruker finnes');
  const locA = randomUUID();
  const locB = randomUUID();
  const locC = randomUUID();
  const dev = '70:ee:50:00:00:01';
  const mod = '02:00:00:00:00:02';
  const now = new Date('2026-11-02T10:00:00Z');
  try {
    await db.insert(locations).values([
      { id: locA, userId: user.id, name: 'TEST klima A', netatmoDeviceId: dev, netatmoModuleId: mod },
      { id: locB, userId: user.id, name: 'TEST klima B (hovedstasjon)', netatmoDeviceId: dev, netatmoModuleId: dev },
      { id: locC, userId: user.id, name: 'TEST klima C (feiler)', netatmoDeviceId: 'xx', netatmoModuleId: 'yy' },
    ]);

    const calls: Record<string, string>[] = [];
    // 20 sommerdager (jun 2026) og 15 vinterdager (jan 2026), temp 20 / 4
    const body: Record<string, number[]> = {};
    for (const d of days('2026-06-01', 20, 20)) body[unixOf(d.date)] = [18, 22, 20, 30, 50, 40];
    for (const d of days('2026-01-10', 15, 4)) body[unixOf(d.date)] = [2, 6, 4, 20, 40, 30];
    const api: ApiFn = async <T>(_u: string, path: string, query: Record<string, string> = {}) => {
      assert.equal(path, '/api/getmeasure');
      if (query.device_id === 'xx') throw new Error('nede');
      calls.push(query);
      return { body } as T;
    };

    const res = await syncUser(user.id, api, now);
    assert.deepEqual(res, { locations: 2, days: 70 });
    assert.equal(calls.length, 2);
    const callA = calls.find((q) => q.module_id === mod)!;
    const callB = calls.find((q) => !('module_id' in q))!;
    assert.ok(callA && callB, 'hovedstasjonen sender ikke module_id');
    assert.equal(callA.date_begin, String(unixOf('2025-11-02'))); // ingen rader: 365 dager bakover
    assert.equal(callA.date_end, String(now.getTime() / 1000));

    const rows = await db.select().from(climateDaily).where(eq(climateDaily.locationId, locA));
    assert.equal(rows.length, 35);
    const jun1 = rows.find((r) => r.date === '2026-06-01')!;
    assert.equal(jun1.tempMin, '18.0');
    assert.equal(jun1.tempAvg, '20.0');
    assert.equal(jun1.humidityAvg, 40);
    const [locRow] = await db.select().from(locations).where(eq(locations.id, locA));
    assert.equal(locRow.tempSummerAvg, '20.0');
    assert.equal(locRow.tempWinterAvg, '4.0');

    // Andre kjøring: har rader, hent fra siste dato (2026-06-20) minus 2 dager, og oppdater i stedet for å duplisere
    calls.length = 0;
    const body2: Record<string, number[]> = { [unixOf('2026-06-20')]: [10, 30, 25, 20, 60, 50] };
    const api2: ApiFn = async <T>(_u: string, _p: string, query: Record<string, string> = {}) => {
      calls.push(query);
      if (query.device_id === 'xx') throw new Error('nede');
      return { body: body2 } as T;
    };
    await syncUser(user.id, api2, now);
    assert.equal(calls.find((q) => q.module_id === mod)!.date_begin, String(unixOf('2026-06-18')));
    const rows2 = await db.select().from(climateDaily).where(eq(climateDaily.locationId, locA));
    assert.equal(rows2.length, 35);
    assert.equal(rows2.find((r) => r.date === '2026-06-20')!.tempAvg, '25.0');
    assert.equal(rows2.find((r) => r.id === jun1.id)!.date, '2026-06-01'); // eksisterende id beholdes
  } finally {
    for (const id of [locA, locB, locC]) await db.delete(locations).where(eq(locations.id, id)); // climate_daily slettes med cascade
  }
  assert.deepEqual(await rowCounts(), before);
});

test('syncUser: kaster feilen når alle steder feiler', { skip: !hasDb }, async () => {
  const { db, locations, users, syncUser } = M();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'elin91sim@gmail.com'));
  const id = randomUUID();
  const before = await rowCounts();
  try {
    await db.insert(locations).values({ id, userId: user.id, name: 'TEST klima feil', netatmoDeviceId: 'a', netatmoModuleId: 'b' });
    const api: ApiFn = async () => {
      throw new Error('boom');
    };
    // Bare vårt sted skal feile: andre brukerstedet med modul kan finnes, så sjekk at feilen kommer fra api
    await assert.rejects(syncUser(user.id, api, new Date('2026-11-02T10:00:00Z')), /boom/);
  } finally {
    await db.delete(locations).where(eq(locations.id, id));
  }
  assert.deepEqual(await rowCounts(), before);
});


const TODAY = '2026-11-02';
const day = (n: number) => {
  const d = new Date(`${TODAY}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

test('climateSummary, climateSummaries og measuredHumidity mot syntetiske rader', { skip: !hasDb }, async () => {
  const { db, climateDaily, locations, users, climateSummary, climateSummaries, measuredHumidity } = M();
  const before = await rowCounts();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'elin91sim@gmail.com'));
  assert.ok(user, 'testbruker finnes');
  const inside = randomUUID();
  const balcony = randomUUID();
  const sparse = randomUUID();
  const empty = randomUUID();
  try {
    await db.insert(locations).values([
      { id: inside, userId: user.id, name: 'TEST sammendrag inne' },
      { id: balcony, userId: user.id, name: 'TEST sammendrag balkong', isOutdoor: true },
      { id: sparse, userId: user.id, name: 'TEST sammendrag få dager' },
      { id: empty, userId: user.id, name: 'TEST sammendrag uten data' },
    ]);
    const rows = [];
    for (let n = 0; n < 30; n++) {
      const t = 22 + (n % 4); // 22..25
      rows.push({ id: randomUUID(), userId: user.id, locationId: inside, date: day(n), tempMin: String(t - 0.5), tempMax: String(t + 0.5), tempAvg: String(t), humidityMin: 33, humidityMax: 43, humidityAvg: 38 });
      rows.push({ id: randomUUID(), userId: user.id, locationId: balcony, date: day(n), tempMin: '0.0', tempMax: '9.0', tempAvg: '4.0', humidityMin: 80, humidityMax: 93, humidityAvg: 86 });
    }
    // Bare 5 dager med fuktighet siste 14: for lite til å bruke målingene
    for (let n = 0; n < 5; n++) rows.push({ id: randomUUID(), userId: user.id, locationId: sparse, date: day(n), tempMin: '20.0', tempMax: '22.0', tempAvg: '21.0', humidityMin: 30, humidityMax: 40, humidityAvg: 35 });
    await db.insert(climateDaily).values(rows);

    const s = (await climateSummary(user.id, inside, 30, TODAY))!;
    assert.equal(s.days, 30);
    assert.equal(s.tempMin, 21.5);
    assert.equal(s.tempMax, 25.5);
    assert.equal(s.tempAvg, 23.4); // 703 / 30
    assert.deepEqual([s.humidityMin, s.humidityMax, s.humidityAvg], [33, 43, 38]);
    assert.equal((await climateSummary(user.id, inside, 7, TODAY))!.days, 7);
    assert.equal(await climateSummary(user.id, empty, 30, TODAY), null);
    assert.equal(await climateSummary(randomUUID(), inside, 30, TODAY), null, 'bare brukerens egne steder');
    assert.equal(await climateSummary(user.id, inside, 30, '2025-01-01'), null, 'ingen rader i vinduet');

    const many = await climateSummaries(user.id, [inside, balcony, empty], 30, TODAY);
    assert.deepEqual([...many.keys()].sort(), [balcony, inside].sort());
    assert.deepEqual([many.get(balcony)!.tempMin, many.get(balcony)!.tempMax, many.get(balcony)!.humidityAvg], [0, 9, 86]);

    const hum = await measuredHumidity(user.id, TODAY, [inside, balcony, sparse, empty]);
    assert.equal(hum.get(inside), 38);
    assert.equal(hum.get(balcony), 86);
    assert.equal(hum.has(sparse), false, 'færre enn 7 dager gir ingen måling');
    assert.equal(hum.has(empty), false);
    const all = await measuredHumidity(user.id, TODAY);
    assert.equal(all.get(inside), 38);
  } finally {
    for (const id of [inside, balcony, sparse, empty]) await db.delete(locations).where(eq(locations.id, id)); // climate_daily slettes med cascade
  }
  assert.deepEqual(await rowCounts(), before);
});

test('scheduleDue: dusjing følger målt fuktighet', { skip: !hasDb }, async () => {
  const { scheduleDue, needsMisting, DRY_HUMIDITY } = await import('./due');
  assert.equal(DRY_HUMIDITY, 45);
  const base = { isOutdoor: false, humidity: null, potOnVacation: null } as const;
  assert.equal(needsMisting({ ...base, measuredHumidity: 38 }, 6), true); // sommer, men tørt
  assert.equal(needsMisting({ ...base, measuredHumidity: 55 }, 12), false); // fyringssesong, men fuktig
  assert.equal(needsMisting({ ...base }, 12), true);
  assert.equal(needsMisting({ ...base }, 6), false);

  const s = { id: 's', userId: 'u', plantId: 'p', taskType: 'dusjing', customLabel: '', intervalDays: 3, seasonalIntervals: null, dueOn: null, learnedFactor: '1.00', snoozedUntil: null, enabled: true } as never;
  const p = { id: 'p', archivedAt: null, status: 'aktiv', onVacation: false, createdAt: new Date('2026-10-01T10:00:00Z') } as never;
  assert.equal(scheduleDue(s, p, { ...base, measuredHumidity: 38 }, '2026-10-30', [], TODAY).due, '2026-11-02');
  assert.equal(scheduleDue(s, p, { ...base, measuredHumidity: 55 }, '2026-10-30', [], TODAY).skip, 'ikke-nå');
});

test('dueTasks: dusjing vises med tørr måling og forsvinner med fuktig', { skip: !hasDb }, async () => {
  const { db, climateDaily, locations, zones, plants, schedules, users } = M();
  const { dueTasks } = await import('./due');
  const before = await rowCounts();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'elin91sim@gmail.com'));
  const loc = randomUUID();
  const zone = randomUUID();
  const plant = randomUUID();
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' });
  const dayOf = (n: number) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const setHumidity = async (h: number) => {
    await db.delete(climateDaily).where(eq(climateDaily.locationId, loc));
    await db.insert(climateDaily).values(Array.from({ length: 14 }, (_, n) => ({ id: randomUUID(), userId: user.id, locationId: loc, date: dayOf(n), humidityAvg: h })));
  };
  try {
    await db.insert(locations).values({ id: loc, userId: user.id, name: 'TEST dusjing sted' });
    await db.insert(zones).values({ id: zone, userId: user.id, locationId: loc, name: 'TEST dusjing sone' });
    await db.insert(plants).values({ id: plant, userId: user.id, name: 'TEST dusjeplante', zoneId: zone, createdAt: new Date('2020-01-01T10:00:00Z') });
    await db.insert(schedules).values({ id: randomUUID(), userId: user.id, plantId: plant, taskType: 'dusjing', intervalDays: 3 });
    const has = async () => (await dueTasks(user.id, today, today)).some((t) => t.plantId === plant && t.taskType === 'dusjing');
    await setHumidity(38);
    assert.equal(await has(), true);
    await setHumidity(55);
    assert.equal(await has(), false);
  } finally {
    await db.delete(plants).where(eq(plants.id, plant)); // planer slettes med cascade
    await db.delete(locations).where(eq(locations.id, loc)); // soner og klimarader slettes med cascade
  }
  assert.deepEqual(await rowCounts(), before);
});

after(() => {
  // Databasepoolen holder prosessen i live
  setTimeout(() => process.exit(0), 50).unref();
});
