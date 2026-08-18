import fs from 'fs/promises';
import path from 'path';
import type { Plant, CareTask, Location, Pot, Fertilizer, AppSettings } from '@/lib/types';

export const DATA_DIR = path.join(process.cwd(), 'data');
export const IMAGES_DIR = path.join(DATA_DIR, 'images');

export interface SettingsData {
  locations: Location[];
  pots: Pot[];
  fertilizers: Fertilizer[];
  settings: AppSettings;
}

const SEED_LOCATIONS: Location[] = [
  {
    id: 'balkong',
    name: 'Balkong',
    description: 'Sørvendt balkong i 11. etasje med tak og klart glassrekkverk.',
    isOutdoor: true,
    zones: [
      { id: 'balkong-ost', name: 'Kortvegg øst', isRainExposed: false, lightCondition: 'halvskygge', hasGrowLight: false, hasHeatMat: false },
      { id: 'balkong-vest', name: 'Kortvegg vest', isRainExposed: false, lightCondition: 'halvskygge', hasGrowLight: false, hasHeatMat: false },
      { id: 'balkong-utstikker', name: 'Utstikker', isRainExposed: true, lightCondition: 'halvskygge', hasGrowLight: false, hasHeatMat: false, description: 'Frostet glassrekkverk, ingen tak — regnutsatt. Frostet glass demper direkte sol.' },
      { id: 'balkong-husvegg', name: 'Inntil husveggen', isRainExposed: false, lightCondition: 'full-sol', hasGrowLight: false, hasHeatMat: false, description: 'Sørvendt balkong — solen skinner rett inn mot husveggen gjennom klart glassrekkverk.' },
    ],
  },
  {
    id: 'kontor',
    name: 'Kontor',
    description: 'Innendørs rom, sør-vest i leiligheten.',
    isOutdoor: false,
    zones: [
      { id: 'kontor-vindu-vest', name: 'Vindu vest', isRainExposed: false, lightCondition: 'halvskygge', hasGrowLight: false, hasHeatMat: false },
      { id: 'kontor-balkongdor', name: 'Balkongdør sør', isRainExposed: false, lightCondition: 'full-sol', hasGrowLight: false, hasHeatMat: false },
    ],
  },
  {
    id: 'soverom',
    name: 'Soverom',
    description: 'Innendørs rom, nord-vest i leiligheten.',
    isOutdoor: false,
    zones: [
      { id: 'soverom-vindu-vest', name: 'Vindu vest', isRainExposed: false, lightCondition: 'halvskygge', hasGrowLight: true, hasHeatMat: true, description: 'Mulighet for grolys og varmematte' },
    ],
  },
];

const SEED_FERTILIZERS: Fertilizer[] = [
  {
    id: 'markkompost',
    name: 'Markkompost (vermikompost)',
    type: 'annet',
    composition: 'hjemmelaget',
    npkRatio: '1-0,5-1',
    role: 'jordforbedrer',
    releaseSpeed: 'langsom',
    frequency: 'Ved planting eller som toppdressing ved behov',
    minIntervalWeeks: 4,
    dose: '5-20% av jordvolum ved innblanding, eller tynt lag som toppdressing',
    application: 'Bland inn i jord ved planting, eller strø rundt etablerte planter og rak lett inn',
    bestFor: ['spirer', 'frøsåing', 'tomat', 'potet', 'bladgrønt', 'hvitløk (toppdressing)'],
    avoidFor: ['samme sted som sterk gjødsel samme måned'],
    warnings: ['Begrenset mengde fra liten bøtte — prioriter der det monner mest', 'Sjekk for kokonger/mark før bruk'],
    quantityNote: 'Begrenset, koloni i oppbygging',
    active: true,
  },
  {
    id: 'phc-opf-granular',
    name: 'Sukker-vinasse (PHC OPF Granular)',
    type: 'granulat',
    composition: 'organisk',
    npkRatio: '11-0-5',
    role: 'hovednæring',
    releaseSpeed: 'langsom',
    frequency: '1 gang per sesong (vår/planting), evt. én boost midtsommers',
    minIntervalWeeks: 6,
    dose: '~25-50 g/m² (ca. 1 ss per blomsterkasse på 0,25 m²)',
    application: 'Bland inn i øvre 3-5 cm av jorda, vann etter innstrøing',
    bestFor: ['bladplanter', 'gressløk', 'ruccola', 'dill', 'koriander', 'klatreplanter i etablering', 'ettårige blomster'],
    avoidFor: ['fruktplanter alene (mangler P)', 'bønner/erter (egen N-fiksering)', 'planter på vei mot dvale'],
    warnings: ['Langtidsvirkende — ALDRI hver 14. dag', '~50% av N frigjøres første 30 dager, deretter ~1,5 g/kg/uke', 'Hygroskopisk — oppbevar tørt'],
    active: true,
  },
  {
    id: 'npk-16-6-12',
    name: 'NPK 16-6-12 langtidsvirkende',
    type: 'granulat',
    composition: 'mineralsk',
    npkRatio: '16-6-12',
    role: 'hovednæring',
    releaseSpeed: 'langsom',
    frequency: '1-2 ganger per sesong',
    minIntervalWeeks: 6,
    dose: '1 ss per 10 L potte ved planting, 1 ts ved delgjødsling/hypping',
    application: 'Bland inn ved planting med 3-5 cm jord-buffer mellom granulat og røtter/knoll',
    bestFor: ['potet', 'grønnsaker', 'næringskrevende vekster', 'tomat (basis i bunnjord)'],
    avoidFor: ['bønner/erter', 'planter på vei mot dvale'],
    warnings: ['Høyt N — kan gi bladvekst på bekostning av frukt/blomst hvis overdosert', 'Hold granulat unna direkte kontakt med røtter/knoll'],
    active: true,
  },
  {
    id: 'flytende-plantegjodsel',
    name: 'Flytende plantegjødsel',
    type: 'flytende',
    composition: 'mineralsk',
    npkRatio: '7-1-5',
    role: 'hovednæring',
    releaseSpeed: 'rask',
    frequency: '1x/uke (tomat) til hver 2.-3. uke (bladplanter)',
    minIntervalWeeks: 1,
    dose: 'Etter etikett, gjerne halv dose i potter',
    application: 'Løs opp i vannet, vann ved rotsonen — aldri på tørr jord',
    bestFor: ['tomat', 'inneplanter', 'fruktsettende planter (relativt høy K)'],
    avoidFor: ['tørr jord (vann lett først)'],
    warnings: ['Vaskes raskt ut — derfor regelmessig bruk', 'Snart tom'],
    quantityNote: 'Snart tom',
    active: false,
  },
  {
    id: 'trim-plantenaring',
    name: 'Trim Plantenæring',
    type: 'flytende',
    composition: 'organisk',
    npkRatio: '1,3-0,3-1,0',
    role: 'biostimulant',
    releaseSpeed: 'rask',
    frequency: 'Hver 2. uke som tillegg',
    minIntervalWeeks: 2,
    dose: '20 ml (1 kapsel) per liter vann',
    application: 'Vann med oppløsningen ved rotsonen',
    bestFor: ['flerårige potter (villvin)', 'jord som taper struktur', 'støtte til næringsopptak', 'rotutvikling'],
    avoidFor: ['som eneste næring for sultne planter (tomat/potet i fruktfase)'],
    warnings: ['Svært lav NPK — primært biostimulant, IKKE hovednæring', 'Humussyre 38%/fulvinsyre 17% av ts, pH 5', 'Trygg — lav risiko for overdosering'],
    active: true,
  },
  {
    id: 'bananskallvann',
    name: 'Bananskallvann',
    type: 'flytende',
    composition: 'hjemmelaget',
    npkRatio: undefined,
    role: 'supplement',
    releaseSpeed: 'rask',
    frequency: '1x/uke ved blomstring/fruktsetting',
    minIntervalWeeks: 1,
    dose: '~1 dl per plante som del av vanning',
    application: 'Bløtlegg oppkuttet skall 24t i romtemp, sil av, bruk ferskt',
    bestFor: ['tomat (blomstring/frukt)', 'potet (blomstring)'],
    avoidFor: ['som hovednæring (for svak)'],
    warnings: ['ALDRI 48t+ bløtlegging — gjærer og blir slimete', 'Variabel/svak konsentrasjon', 'Bruk ferskt (samme/neste dag)', 'Alternativ: grav knust skall ned for langsom frigjøring'],
    active: true,
  },
  {
    id: 'eggeskall',
    name: 'Pulverisert eggeskall',
    type: 'annet',
    composition: 'hjemmelaget',
    npkRatio: undefined,
    role: 'kalsiumkilde',
    releaseSpeed: 'svært langsom',
    frequency: 'Ved planting/omplanting',
    minIntervalWeeks: 0,
    dose: 'En neve fint pulver innblandet i jord',
    application: 'Pulveriser fint (morter/kvern), bland inn i jord ved rotsonen',
    bestFor: ['tomat (forebygger griffelråte)', 'kalsiumkrevende planter'],
    avoidFor: ['situasjoner med behov for rask effekt'],
    warnings: ['Grove biter virker knapt — må pulveriseres fint', 'Effekt over måneder, ikke akutt', 'Hever pH svakt', 'For raskere effekt: eggeskall + eddik over et døgn, fortynn 1:10'],
    active: true,
  },
  {
    id: 'kaffegrut',
    name: 'Tørket kaffegrut',
    type: 'annet',
    composition: 'hjemmelaget',
    npkRatio: '2-0,3-0,3',
    role: 'jordforbedrer',
    releaseSpeed: 'langsom',
    frequency: 'Hver 2.-3. uke i små mengder',
    minIntervalWeeks: 2,
    dose: 'Tynt lag (0,5-1 cm) raket inn',
    application: 'Strø tynt og rak inn i øvre jord, eller bruk som lett mulch',
    bestFor: ['jordforbedring', 'lett mulch mot fordamping', 'mat til vermikompost-bøtta'],
    avoidFor: ['tykt/fuktig lag (klumper, blir hydrofobt)'],
    warnings: ['Svakt sur (pH ~6,5)', 'Forsiktig på tørr jord', 'Aldri tykt lag'],
    active: true,
  },
];

const SEED_POTS: Pot[] = [
  { id: 'plantekasse-metall', name: 'Plantekasse', sizeLiters: 150, locationId: 'balkong', zoneId: 'balkong-ost' },
  { id: 'mini-drivhus', name: 'Mini-drivhus', sizeLiters: 30, locationId: 'balkong', zoneId: 'balkong-utstikker' },
  { id: 'gra-botte-ii', name: 'Grå bøtte II', sizeLiters: 10, locationId: 'balkong', zoneId: 'balkong-vest' },
  { id: 'gra-botte-x', name: 'Grå bøtte X', sizeLiters: 10, locationId: 'balkong', zoneId: 'balkong-utstikker' },
  { id: 'felleskjopet-botte', name: 'Felleskjøpet-bøtte', sizeLiters: 8, locationId: 'balkong', zoneId: 'balkong-vest' },
  { id: 'eco-pot', name: 'Eco-pot', sizeLiters: 22, locationId: 'balkong', zoneId: 'balkong-utstikker' },
  { id: 'rotting-potte', name: 'Rotting-potte', sizeLiters: 5, locationId: 'balkong', zoneId: 'balkong-vest' },
  { id: 'svart-potte-fat', name: 'Svart potte på fat', sizeLiters: 8, locationId: 'balkong', zoneId: 'balkong-utstikker' },
];

const DEFAULT_SETTINGS: SettingsData = {
  locations: SEED_LOCATIONS,
  pots: SEED_POTS,
  fertilizers: SEED_FERTILIZERS,
  settings: {
    city: 'Oslo',
    snoozeDefaultDays: 2,
    geminiModel: 'gemini-3.1-flash-lite',
    geminiModels: [
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
      { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    ],
  },
};

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(IMAGES_DIR, { recursive: true });
}

async function readFile<T>(filename: string, fallback: T): Promise<T> {
  try {
    const content = await fs.readFile(path.join(DATA_DIR, filename), 'utf-8');
    return JSON.parse(content) as T;
  } catch {
    return fallback;
  }
}

// Serializes writes per filename so overlapping requests can't interleave,
// and writes atomically (temp file + rename) so a reader never sees a
// partially-written file.
const writeQueues = new Map<string, Promise<unknown>>();

async function writeFile(filename: string, data: unknown): Promise<void> {
  const targetPath = path.join(DATA_DIR, filename);
  const tempPath = path.join(
    DATA_DIR,
    `.${filename}.${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`
  );
  const content = JSON.stringify(data, null, 2);

  const previous = writeQueues.get(filename) ?? Promise.resolve();
  const task = previous.catch(() => {}).then(async () => {
    await ensureDataDir();
    try {
      await fs.writeFile(tempPath, content, 'utf-8');
      await fs.rename(tempPath, targetPath);
    } catch (err) {
      await fs.unlink(tempPath).catch(() => {});
      throw err;
    }
  });

  writeQueues.set(filename, task);
  await task;
}

const SEED_PLANTS: Plant[] = [
  {
    id: 'b3f8a1c2-4d7e-4b9f-a2c1-8e5d3f6b0a7c',
    name: 'klatrevillvin',
    commonName: 'Klatrevillvin',
    type: 'staude',
    status: 'aktiv',
    locationId: 'balkong',
    zoneId: 'balkong-ost',
    potId: 'plantekasse-metall',
    photoHistory: [],
    lifecycleHistory: [],
    createdAt: '2026-06-16T00:00:00.000Z',
  },
];

export async function readPlants(): Promise<Plant[]> {
  const data = await readFile<any[]>('plants.json', SEED_PLANTS);
  return data.map((p: any) => {
    if ('growthStage' in p && !('status' in p)) {
      const { growthStage, ...rest } = p;
      return { ...rest, status: 'aktiv' as const };
    }
    return p as Plant;
  });
}

export async function writePlants(plants: Plant[]): Promise<void> {
  await writeFile('plants.json', plants);
}

export async function readTasks(): Promise<CareTask[]> {
  return readFile<CareTask[]>('tasks.json', []);
}

export async function writeTasks(tasks: CareTask[]): Promise<void> {
  await writeFile('tasks.json', tasks);
}

export async function readSettings(): Promise<SettingsData> {
  return readFile<SettingsData>('settings.json', DEFAULT_SETTINGS);
}

export async function writeSettings(data: SettingsData): Promise<void> {
  await writeFile('settings.json', data);
}
