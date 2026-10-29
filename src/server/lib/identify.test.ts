// Kjør: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plantIdPrompt, plantIdSchema, seedPacketPrompt, seedPacketSchema } from './identify';

// Eksempel-svar i samme form som Gemini gir (forkortet)
const plantReply = {
  isPlant: true,
  name: 'Vindusblad',
  latinName: 'Monstera deliciosa',
  lifespan: 'staude',
  confidence: 'høy',
  notes: 'Store, fliket blader med hull. Lyst uten direkte sol, vann når toppen av jorda er tørr.',
  alternatives: [
    { name: 'Philodendron', latinName: 'Thaumatophyllum bipinnatifidum', lifespan: 'staude', why: 'Lignende fliket blad' },
    { name: 'Monstera adansonii', latinName: 'Monstera adansonii', lifespan: 'staude', why: 'Samme slekt, mindre blader' },
  ],
};

test('plante: gyldig svar passer skjemaet', () => {
  const r = plantIdSchema.parse(plantReply);
  assert.equal(r.name, 'Vindusblad');
  assert.equal(r.lifespan, 'staude');
  assert.equal(r.confidence, 'høy');
  assert.equal(r.alternatives.length, 2);
});

test('plante: store bokstaver, engelske ord og tomme felt normaliseres', () => {
  const r = plantIdSchema.parse({
    ...plantReply,
    lifespan: 'Perennial',
    confidence: 'Medium',
    latinName: '  ',
    alternatives: [{ name: 'Basilikum', lifespan: 'Annual' }, ...plantReply.alternatives, plantReply.alternatives[0]],
  });
  assert.equal(r.lifespan, 'staude');
  assert.equal(r.confidence, 'middels');
  assert.equal(r.latinName, null);
  assert.equal(r.alternatives.length, 3, 'maks tre alternativer');
  assert.deepEqual(r.alternatives[0], { name: 'Basilikum', latinName: null, lifespan: 'ettårig', why: null });
});

test('plante: ukjent levetid og sikkerhet gir null og «lav»', () => {
  const r = plantIdSchema.parse({ ...plantReply, lifespan: 'toårig?', confidence: 'kanskje', alternatives: undefined });
  assert.equal(r.lifespan, null);
  assert.equal(r.confidence, 'lav');
  assert.deepEqual(r.alternatives, []);
});

test('plante: ikke en plante', () => {
  const r = plantIdSchema.parse({ isPlant: false, name: null, latinName: null, lifespan: null, confidence: 'lav', notes: null, alternatives: [] });
  assert.equal(r.isPlant, false);
  assert.equal(r.name, null);
});

test('plante: mangler isPlant eller feil type avvises (geminiJson prøver igjen)', () => {
  const { isPlant: _, ...noFlag } = plantReply;
  assert.equal(plantIdSchema.safeParse(noFlag).success, false);
  assert.equal(plantIdSchema.safeParse({ ...plantReply, alternatives: 'ingen' }).success, false);
  assert.equal(plantIdSchema.safeParse({ ...plantReply, alternatives: [{ name: '' }] }).success, false);
});

const seedReply = {
  isSeedPacket: true,
  name: 'Tomat',
  variety: "Gardener's Delight",
  latinName: 'Solanum lycopersicum',
  lifespan: 'ettårig',
  confidence: 'høy',
  sowingInfo: {
    sowing: 'Så 0,5 cm dypt i såjord.',
    indoorStart: 'Forkultiveres inne i mars–april ved 20–25 °C.',
    transplanting: 'Plantes ut i drivhus i mai, ute etter siste frost i juni.',
    spacing: '50 cm mellom planter.',
    daysToMaturity: 'Ca. 60–70 dager fra utplanting.',
  },
  notes: 'Små, søte cherrytomater. Trenger støtte.',
};

test('frøpose: gyldig svar passer skjemaet', () => {
  const r = seedPacketSchema.parse(seedReply);
  assert.equal(r.variety, "Gardener's Delight");
  assert.equal(r.sowingInfo.spacing, '50 cm mellom planter.');
});

test('frøpose: mangler sowingInfo og tomme felt blir null', () => {
  const r = seedPacketSchema.parse({ ...seedReply, sowingInfo: undefined, variety: '' });
  assert.equal(r.variety, null);
  assert.deepEqual(r.sowingInfo, { sowing: null, indoorStart: null, transplanting: null, spacing: null, daysToMaturity: null });
});

test('frøpose: uten isSeedPacket avvises', () => {
  const { isSeedPacket: _, ...rest } = seedReply;
  assert.equal(seedPacketSchema.safeParse(rest).success, false);
});

test('prompter: by og måned er med', () => {
  const p = plantIdPrompt({ city: 'Trondheim', today: '2026-10-29' });
  assert.match(p, /Trondheim/);
  assert.match(p, /oktober/);
  assert.match(seedPacketPrompt({ city: null, today: '2026-03-02' }), /Norge.*mars/s);
});
