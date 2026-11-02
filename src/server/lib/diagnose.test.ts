// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildChatContents,
  buildDiagnosePrompt,
  buildPlantContext,
  chatHistorySchema,
  diagnosisLine,
  diagnosisSchema,
  plainText,
  type DiagnoseContext,
} from './diagnose';

const ctx = (over: Partial<DiagnoseContext> = {}): DiagnoseContext => ({
  today: '2026-10-29',
  city: 'Trondheim',
  plant: {
    name: 'Monstera',
    commonName: 'Vindusblad',
    latinName: 'Monstera deliciosa',
    lifespan: 'staude',
    status: 'aktiv',
    inGround: false,
    soil: 'Barkblanding',
    notes: null,
    potDiameterCm: 24,
    potMaterial: 'terrakotta',
    hasDrainage: true,
  },
  location: { name: 'Stua', isOutdoor: false, tempSummerAvg: '22.0', tempWinterAvg: null },
  zone: {
    name: 'Ved vinduet',
    description: null,
    lightLevel: 'indirekte',
    windowDirection: 'V',
    distanceToWindowCm: 150,
    luxSummer: null,
    luxWinter: 0,
    humidity: 'lav',
    isRainExposed: false,
    hasGrowLight: false,
    growLightHours: null,
    hasHeatMat: false,
    nearHeatSource: true,
  },
  pot: null,
  schedules: [
    { taskType: 'vanning', customLabel: '', intervalDays: 7, enabled: true },
    { taskType: 'dusjing', customLabel: '', intervalDays: 3, enabled: false },
  ],
  log: [
    { occurredOn: '2026-10-25', kind: 'stell', type: 'gjødsling', outcome: 'utført', note: null, fertilizer: { name: 'Plantenæring', type: 'flytende', npk: '7-3-6' } },
    { occurredOn: '2026-10-20', kind: 'stell', type: 'vanning', outcome: 'hoppet-over', note: 'fuktig jord', fertilizer: null },
    { occurredOn: '2026-10-01', kind: 'milepæl', type: 'ompottet', outcome: 'utført', note: '{"diagnosis":"x"}', fertilizer: null },
  ],
  diagnoses: [{ occurredOn: '2025-05-01', note: JSON.stringify({ healthy: false, diagnosis: 'Spinnmidd', severity: 'moderat', cause: 'Tørr luft' }) }],
  ...over,
});

test('diagnosisSchema godtar v1-formatet og normaliserer', () => {
  const sick = diagnosisSchema.parse({
    plantGuess: 'Monstera',
    healthy: false,
    diagnosis: 'Overvanning',
    cause: 'For hyppig vanning',
    treatment: 'La jorden tørke opp',
    prevention: 'Vann sjeldnere',
    severity: 'Moderat',
  });
  assert.deepEqual(sick.treatment, ['La jorden tørke opp']);
  assert.equal(sick.severity, 'moderat');

  const healthy = diagnosisSchema.parse({ plantGuess: 'Monstera', healthy: true, summary: 'Ser fin ut', severity: 'mild' });
  assert.equal(healthy.diagnosis, 'Frisk');
  assert.equal(healthy.severity, undefined);
  assert.deepEqual(healthy.treatment, []);

  // Ukjent alvorlighet og null-felt forkaster ikke svaret
  const odd = diagnosisSchema.parse({ healthy: false, diagnosis: 'Gule blader', severity: 'medium', cause: null, treatment: null });
  assert.equal(odd.severity, undefined);
  assert.equal(odd.cause, undefined);
  assert.equal(diagnosisSchema.parse({ healthy: false, severity: 'høy' }).severity, 'alvorlig');
  assert.equal(diagnosisSchema.parse({ healthy: false }).diagnosis, 'Uklart problem');

  assert.equal(diagnosisSchema.safeParse({ diagnosis: 'x' }).success, false, 'healthy mangler');
  assert.equal(diagnosisSchema.safeParse({ healthy: 'nei' }).success, false);
});

test('buildPlantContext tar med plassering, potte, plan, logg og tidligere diagnoser', () => {
  const text = buildPlantContext(ctx());
  assert.match(text, /2026-10-29 \(høst\)/);
  assert.match(text, /Monstera Vindusblad \(Monstera deliciosa\)/);
  assert.match(text, /Stua \(inne\), ~22 °C sommer/);
  assert.match(text, /Lys: indirekte, V-vindu, 150 cm fra vinduet/);
  assert.doesNotMatch(text, /lux/, '0 lux skal ikke vises');
  assert.match(text, /Luftfuktighet: lav/);
  assert.match(text, /Regnutsatt: nei/);
  assert.match(text, /nær varmekilde/);
  assert.match(text, /Potte: Ø24 cm, terrakotta, drenering: ja/);
  assert.match(text, /Jord: Barkblanding/);
  assert.match(text, /Pleieplan: vanning hver 7\. dag$/m, 'avslått dusjing er ikke med');
  assert.match(text, /2026-10-25: gjødsling – Plantenæring, flytende, NPK 7-3-6/);
  assert.match(text, /2026-10-20: vanning – hoppet over \(«fuktig jord»\)/);
  assert.match(text, /2026-10-01: milepæl: ompottet$/m, 'JSON-notater tas ikke med i loggen');
  assert.match(text, /Tidligere diagnoser:\n {2}- 2025-05-01: Spinnmidd \(moderat\) årsak: Tørr luft/);
});

test('buildPlantContext uten sone, med delt potte og tom logg', () => {
  const text = buildPlantContext(
    ctx({ zone: null, location: null, pot: { name: 'Plantekasse', sizeLiters: '40.0', diameterCm: null, material: 'tre', hasDrainage: null }, log: [], diagnoses: [], city: null }),
  );
  assert.match(text, /Sted: ikke registrert/);
  assert.match(text, /Potte: delt potte «Plantekasse», 40 L, tre$/m);
  assert.match(text, /Logg siste 6 uker: ingenting registrert/);
  assert.doesNotMatch(text, /By:|Tidligere diagnoser/);
  assert.match(buildPlantContext(ctx({ plant: { ...ctx().plant, inGround: true } })), /Potte: i bakken/);
});

test('buildDiagnosePrompt har beskrivelsen og JSON-formatet', () => {
  const prompt = buildDiagnosePrompt(ctx(), '  Gule blader nederst ', 2);
  assert.match(prompt, /De 2 bildene viser planten nå\.\nBrukerens beskrivelse: Gule blader nederst\n/);
  assert.match(prompt, /"severity": "<mild, moderat eller alvorlig/);
  assert.match(buildDiagnosePrompt(ctx(), '', 1), /Bildet viser planten nå\.\n\nVurder/);
});

test('diagnosisLine leser JSON og vanlig tekst', () => {
  assert.equal(diagnosisLine(JSON.stringify({ healthy: true, diagnosis: 'Frisk' })), 'frisk');
  assert.equal(diagnosisLine('Bladlus\npå undersiden'), 'Bladlus på undersiden');
  assert.equal(diagnosisLine(null), 'uten notat');
});

test('chatHistorySchema krever vekselvis samtale som slutter med brukeren', () => {
  const ok = [
    { role: 'user', text: 'Hvor ofte skal jeg vanne?' },
    { role: 'model', text: 'Hver 10. dag.' },
    { role: 'user', text: 'Og om vinteren?' },
  ];
  assert.equal(chatHistorySchema.safeParse(ok).success, true);
  assert.equal(chatHistorySchema.safeParse([]).success, false);
  assert.equal(chatHistorySchema.safeParse(ok.slice(0, 2)).success, false, 'slutter med AI');
  assert.equal(chatHistorySchema.safeParse([ok[1], ok[0]]).success, false, 'starter med AI');
  assert.equal(chatHistorySchema.safeParse([{ role: 'user', text: 'x'.repeat(2001) }]).success, false, 'for lang melding');
  assert.equal(chatHistorySchema.safeParse([{ role: 'user', text: '   ' }]).success, false, 'tom melding');
  const long = Array.from({ length: 31 }, (_, i) => ({ role: i % 2 ? 'model' : 'user', text: 'hei' }));
  assert.equal(chatHistorySchema.safeParse(long).success, false, 'for mange meldinger');
  const big = Array.from({ length: 29 }, (_, i) => ({ role: i % 2 ? 'model' : 'user', text: 'x'.repeat(1500) }));
  assert.equal(chatHistorySchema.safeParse(big).success, false, 'for mye tekst totalt');
});

test('buildChatContents: bilder og data først, diagnosen som AI-svar, så samtalen', () => {
  const result = diagnosisSchema.parse({ healthy: false, diagnosis: 'Overvanning', severity: 'mild', treatment: ['Vann mindre'] });
  const contents = buildChatContents(ctx(), 'Gule blader', [{ inlineData: { mimeType: 'image/webp', data: 'AA' } }], result, [
    { role: 'user', text: 'Må jeg ompotte?' },
  ]);
  assert.deepEqual(
    contents.map((c) => c.role),
    ['user', 'model', 'user'],
  );
  assert.equal(contents[0].parts.length, 2);
  assert.match((contents[0].parts[1] as { text: string }).text, /Brukerens beskrivelse: Gule blader/);
  assert.match((contents[1].parts[0] as { text: string }).text, /Diagnose: Overvanning \(mild\)\.[\s\S]*- Vann mindre/);
  const noImages = buildChatContents(ctx(), '', [], result, [{ role: 'user', text: 'Hei' }]);
  assert.match((noImages[0].parts[0] as { text: string }).text, /ikke lenger tilgjengelige/);
});

test('plainText fjerner markdown', () => {
  assert.equal(plainText('## Råd\n**Vann** mindre.\n* Sjekk røttene'), 'Råd\nVann mindre.\n- Sjekk røttene');
});

test('buildPlantContext: målt klima for stedet, utelatt uten målinger', () => {
  const climate = { days: 30, tempAvg: 23.6, tempMin: 22.5, tempMax: 25.5, humidityAvg: 38, humidityMin: 33, humidityMax: 43 };
  assert.match(buildPlantContext(ctx({ climate })), /- Målt siste 30 dager \(Netatmo\): 22,5–25,5 °C, snitt 23,6 °C; fuktighet 33–43 %, snitt 38 %/);
  assert.ok(!buildPlantContext(ctx()).includes('Målt siste'));
  assert.ok(!buildPlantContext(ctx({ climate: null })).includes('Målt siste'));
});
