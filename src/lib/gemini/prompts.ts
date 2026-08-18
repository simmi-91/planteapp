import { PlantStatus, Fertilizer, PlantLifecycleEvent, LIFECYCLE_EVENT_LABELS } from '@/lib/types';
import { formatLifecycleDate } from '@/lib/utils/dates';

interface CareLogEntry {
  date: string;
  taskType: string;
  fertilizerName?: string;
  fertilizerRole?: string;
  note?: string;
}

interface CarePlanParams {
  name: string;
  latinName?: string;
  type: 'staude' | 'ettårig';
  status: PlantStatus;
  today: string;
  locationDesc: string;
  zoneDesc: string;
  lightCondition: string;
  isRainExposed: boolean;
  potSizeLiters?: number;
  inGround?: boolean;
  potDiameterCm?: number;
  potHeightCm?: number;
  city: string;
  fertilizers?: Fertilizer[];
  lifecycleHistory?: PlantLifecycleEvent[];
  recentLog?: CareLogEntry[];
  notes?: string;
  luxSummer?: number;
  luxWinter?: number;
  windowDirection?: string;
  distanceToWindowM?: number;
  tempSummerAvg?: number;
  tempWinterAvg?: number;
}

const SOURCES = 'Basér svarene på faktabasert kunnskap fra anerkjente hagebrukskilder som The Spruce, RHS (Royal Horticultural Society) og lignende.';

function buildLightDescription(params: Pick<CarePlanParams, 'lightCondition' | 'luxSummer' | 'luxWinter' | 'windowDirection' | 'distanceToWindowM'>): string {
  if (params.luxSummer || params.luxWinter) {
    const parts: string[] = [];
    if (params.luxSummer) parts.push(`~${params.luxSummer} lux sommer`);
    if (params.luxWinter) parts.push(`~${params.luxWinter} lux vinter`);
    if (params.windowDirection) parts.push(`${params.windowDirection}-vendt`);
    if (params.distanceToWindowM) parts.push(`${params.distanceToWindowM} m fra vindu`);
    return parts.join(', ');
  }
  const labels: Record<string, string> = { 'full-sol': 'Full sol', halvskygge: 'Halvskygge', skygge: 'Skygge' };
  return labels[params.lightCondition] ?? params.lightCondition;
}

export function buildCarePlanPrompt(params: CarePlanParams): string {
  const {
    name,
    latinName,
    type,
    status,
    today,
    locationDesc,
    zoneDesc,
    lightCondition,
    isRainExposed,
    potSizeLiters,
    inGround,
    potDiameterCm,
    potHeightCm,
    city,
    fertilizers,
    lifecycleHistory,
    recentLog,
    notes,
    luxSummer,
    luxWinter,
    windowDirection,
    distanceToWindowM,
    tempSummerAvg,
    tempWinterAvg,
  } = params;

  const tempPart = (tempSummerAvg != null || tempWinterAvg != null)
    ? `\nTemperatur: ${[tempSummerAvg != null ? `~${tempSummerAvg}°C sommer` : null, tempWinterAvg != null ? `~${tempWinterAvg}°C vinter` : null].filter(Boolean).join(' / ')}`
    : '';

  const latinPart = latinName ? ` (${latinName})` : '';
  const potPart = inGround
    ? 'Planten er i bakken (ikke i potte).'
    : potSizeLiters
    ? `Pottestørrelse: ${potSizeLiters} liter.`
    : potDiameterCm && potHeightCm
    ? `Potte: Ø${potDiameterCm} cm × ${potHeightCm} cm høy (ca. ${Math.round(Math.PI * (potDiameterCm / 2) ** 2 * potHeightCm / 100) / 10} L).`
    : potDiameterCm
    ? `Potte: Ø${potDiameterCm} cm (høyde ukjent).`
    : potHeightCm
    ? `Potte: ${potHeightCm} cm høy (diameter ukjent).`
    : 'Pottestørrelse ukjent.';

  const sortedHistory = [...(lifecycleHistory ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const historyPart = sortedHistory.length > 0
    ? `\nPlantehistorikk:\n${sortedHistory.map((e) => {
        const dateStr = formatLifecycleDate(e.date, e.datePrecision);
        const label = LIFECYCLE_EVENT_LABELS[e.type] ?? e.type;
        const note = e.notes ? ` (${e.notes})` : '';
        return `- ${dateStr}: ${label}${note}`;
      }).join('\n')}`
    : '';

  const logPart = recentLog && recentLog.length > 0
    ? `\nPleielogg (siste 90 dager):\n${recentLog.map((e) => {
        const fertStr = e.fertilizerName
          ? ` — ${e.fertilizerName}${e.fertilizerRole ? ` [${e.fertilizerRole}]` : ''}`
          : '';
        const noteStr = e.note ? ` ("${e.note}")` : '';
        return `- ${e.date}: ${e.taskType}${fertStr}${noteStr}`;
      }).join('\n')}`
    : '';

  const notesPart = notes ? `\nPlantens egne notater: ${notes}` : '';

  const activeFertilizers = fertilizers?.filter((f) => f.active) ?? [];
  const fertilizerNames = activeFertilizers.map((f) => `"${f.name}"`).join(', ');
  const fertPart = activeFertilizers.length > 0
    ? `\nTilgjengelig gjødsel:\n${activeFertilizers.map((f) => {
        const npk = f.npkRatio ? ` NPK ${f.npkRatio}` : '';
        const qty = f.quantityNote ? ` [${f.quantityNote}]` : '';
        const bestFor = (f.bestFor ?? []).length > 0 ? `\n    Passer for: ${f.bestFor.join(', ')}` : '';
        const avoidFor = (f.avoidFor ?? []).length > 0 ? `\n    Unngå for: ${f.avoidFor.join(', ')}` : '';
        const warnText = (f.warnings ?? []).length > 0 ? `\n    Advarsel: ${f.warnings.join(' / ')}` : '';
        return `- ${f.name} [${f.type}, ${f.role}, ${f.releaseSpeed}]${npk}${qty}`
          + `\n    Dose: ${f.dose} | Påføring: ${f.application}`
          + `\n    Frekvens: ${f.frequency} (min ${f.minIntervalWeeks} uke(r) mellom)`
          + bestFor + avoidFor + warnText;
      }).join('\n')}

Regler for gjødselvalg (følg disse nøyaktig):
1. Velg ÉN hovednæring (rolle: hovednæring) som primærgjødsel — bruk denne i "fertilizingRecommendedType".
2. Du KAN i tillegg nevne maks én supplement eller jordforbedrer fra listen i "fertilizingDosageNote", men kun hvis det gir klar merverdi.
3. Tillatte gjødselnavn: ${fertilizerNames} — anbefal ALDRI noe utenfor denne listen.
4. Respekter "Advarsel"-feltene — særlig mengdebegrensninger.`
    : '';

  const lightDesc = buildLightDescription({ lightCondition, luxSummer, luxWinter, windowDirection, distanceToWindowM });

  const notesInstruction = notes
    ? `\n\nVIKTIG — plantens egne notater (se over) kan inneholde spesifikke instruksjoner fra eieren, f.eks. et eksakt vanningsintervall, en spesifikk vannmengde, eller et unntak fra normal pleie. Slike konkrete instruksjoner i notatene SKAL følges nøyaktig og overstyrer generelle anbefalinger for planteart/sone/lys — bruk dem direkte i "wateringIntervalDays", "wateringNotes", "fertilizingIntervalDays" osv. der de er relevante.`
    : '';

  return `Du er en norsk hageekspert. Lag en detaljert pleieplan for følgende plante. ${SOURCES}

Plante: ${name}${latinPart}
Type: ${type}
Status: ${status === 'dvale' ? 'I dvale / vinterhvile' : 'Aktiv / i vekst'}${historyPart}${logPart}${notesPart}
Dato i dag: ${today}
By: ${city}
Lokasjon: ${locationDesc}
Sone: ${zoneDesc}
Lysforhold: ${lightDesc}${tempPart}
Regnutsatt: ${isRainExposed ? 'Ja' : 'Nei'}
${potPart}${fertPart}${notesInstruction}

Svar KUN med JSON (ingen markdown, ingen forklaringer). JSON-strukturen skal være:
{
  "wateringIntervalDays": <heltall, dager mellom vanning>,
  "wateringNotes": "<veiledning for vanning>",
  "fertilizingIntervalDays": <heltall, dager mellom gjødsling>,
  "fertilizingRecommendedType": "<anbefalt gjødseltype>",
  "fertilizingDosageNote": "<dosering og bruksveiledning>",
  "repottingDates": ["<ISO-dato>", ...],
  "repottingNotes": "<jordtype, pottestørrelse og fremgangsmåte — utelat hvis ingen datoer>",
  "hyppingDates": ["<ISO-dato>, kun for planter der hypping er aktuelt (f.eks. potet) — ellers utelat"],
  "hyppingNotes": "<fremgangsmåte og formål — utelat hvis ikke aktuelt>",
  "pruningDates": ["<ISO-dato>, kun hvis beskjæring er aktuelt — ellers utelat"],
  "pruningNotes": "<hva som skal beskjæres, teknikk og formål — utelat hvis ingen datoer>",
  "mistingIntervalDays": <heltall, kun for planter der bladdusj er aktuelt — ellers utelat>,
  "mistingNotes": "<hva å bruke (vann, kalkfritt vann, neem-olje e.l.) og teknikk — utelat hvis ikke aktuelt>",
  "hardeningSchedule": "<herdingsplan som tekst, eller null>",
  "annualPlan": [{"month": <1-12>, "action": "<handling>", "notes": "<valgfritt>"}],
  "generalNotes": "<generelle råd>",
  "seasonalAdjustments": [{"months": [<månedsnummer>], "wateringIntervalDays": <heltall>, "fertilizingIntervalDays": <heltall eller null>}]
}`;
}

interface PotFertilizingParams {
  potName: string;
  potSizeLiters?: number;
  zoneName: string;
  city: string;
  today: string;
  plants: Array<{
    name: string;
    stage: string;
    fertilizingRecommendedType?: string;
    fertilizingDosageNote?: string;
  }>;
  otherPlantsInPot?: Array<{
    name: string;
    stage: string;
    fertilizingRecommendedType?: string;
  }>;
  recentLog: Array<{
    date: string;
    plantName: string;
    fertilizerName?: string;
    fertilizerRole?: string;
    note?: string;
  }>;
  fertilizers: Fertilizer[];
}

export function buildPotFertilizingPrompt(params: PotFertilizingParams): string {
  const { potName, potSizeLiters, zoneName, city, today, plants, otherPlantsInPot, recentLog, fertilizers } = params;

  const potDesc = potSizeLiters ? `${potName} (${potSizeLiters}L)` : potName;

  const plantsText = plants
    .map((p, i) => {
      const plan = p.fertilizingRecommendedType
        ? `\n  Gjødselplan: ${p.fertilizingRecommendedType}${p.fertilizingDosageNote ? ' – ' + p.fertilizingDosageNote : ''}`
        : '';
      return `${i + 1}. ${p.name} (${p.stage})${plan}`;
    })
    .join('\n');

  const otherPlantsText =
    otherPlantsInPot && otherPlantsInPot.length > 0
      ? `\nAndre planter i potten (gjødsles ikke i dag, men del av samme jordvolum):\n${otherPlantsInPot
          .map((p) => `- ${p.name} (${p.stage})${p.fertilizingRecommendedType ? ` — plan: ${p.fertilizingRecommendedType}` : ''}`)
          .join('\n')}`
      : '';

  const logText =
    recentLog.length > 0
      ? `\nSiste gjødslinger (siste 60 dager):\n${recentLog
          .map(
            (l) =>
              `- ${l.date}: ${l.plantName}${l.fertilizerName ? ' — ' + l.fertilizerName + (l.fertilizerRole ? ` [${l.fertilizerRole}]` : '') : ''}${l.note ? ' ("' + l.note + '")' : ''}`
          )
          .join('\n')}`
      : '\nIngen loggede gjødslinger siste 60 dager.';

  const activeFertilizers = fertilizers.filter((f) => f.active);
  const fertText =
    activeFertilizers.length > 0
      ? `\nTilgjengelig gjødsel:\n${activeFertilizers
          .map((f) => {
            const npk = f.npkRatio ? ` NPK ${f.npkRatio}` : '';
            const qty = f.quantityNote ? ` [${f.quantityNote}]` : '';
            const bestFor = (f.bestFor ?? []).length > 0 ? `\n    Passer for: ${f.bestFor.join(', ')}` : '';
            const avoidFor = (f.avoidFor ?? []).length > 0 ? `\n    Unngå for: ${f.avoidFor.join(', ')}` : '';
            const warnText = (f.warnings ?? []).length > 0 ? `\n    Advarsel: ${f.warnings.join(' / ')}` : '';
            return `- ${f.name} [${f.type}, ${f.role}, ${f.releaseSpeed}]${npk}${qty}`
              + `\n    Dose: ${f.dose} | Påføring: ${f.application}`
              + `\n    Frekvens: ${f.frequency} (min ${f.minIntervalWeeks} uke(r) mellom)`
              + bestFor + avoidFor + warnText;
          })
          .join('\n')}`
      : '';

  const fertilizerNames = activeFertilizers.map((f) => `"${f.name}"`).join(', ');

  return `Du er en norsk hageekspert. Gi en gjødslingsanbefaling for en potte med flere planter. ${SOURCES}

Dato: ${today}
By: ${city}
Potte: ${potDesc} · ${zoneName}

Planter i potten (skal gjødsles i dag):
${plantsText}
${otherPlantsText}
${logText}${fertText}

REGLER (følg disse nøyaktig):
1. Velg ÉN hovednæring (rolle: hovednæring) fra listen som primærgjødsel — den som passer best for flertallet av plantene i dag. Sett denne i "fertilizerToUse".
2. Du KAN i tillegg anbefale maks én supplement eller jordforbedrer fra listen, men kun hvis det gir klar merverdi. Nevn den i "recommendation", ikke i "fertilizerToUse".
3. Tillatte verdier for "fertilizerToUse": ${fertilizerNames || 'null'} — ingen andre.
4. Anbefal ALDRI noe som ikke er på listen (ikke Bananskallvann, Markkompost, eller andre hjemmelagde midler).
5. Hvis ingen hovednæring på listen passer, sett "fertilizerToUse" til null og forklar hvorfor i "recommendation".
6. Respekter "Advarsel"-feltene i gjødsellisten — særlig mengdebegrensninger.

Svar KUN med JSON (ingen markdown):
{
  "recommendation": "<konkret anbefaling — hvilken gjødsel, dose, og hvorfor>",
  "fertilizerToUse": "<eksakt gjødselnavn fra listen, eller null>",
  "dose": "<dosering for denne potten, eller null>",
  "warnings": ["<advarsel hvis relevant>"]
}`;
}

export function buildPlantIdentifyPrompt(today: string, city: string): string {
  return `Du er en norsk planteekspert. Se på bildet og identifiser planten. Bildet kan være av en levende plante eller en frøpose — les tekst på emballasjen hvis det er en frøpose.

Dato i dag: ${today}
By: ${city}

Svar KUN med JSON (ingen markdown, ingen forklaringer). JSON-strukturen skal være:
{
  "name": "<norsk plantenavn for beste treff>",
  "latinName": "<latinsk navn for beste treff>",
  "type": "staude" eller "ettårig",
  "suggestedStage": "<kort beskrivelse av plantefasen>",
  "notes": "<nyttige merknader>",
  "alternatives": [
    { "name": "<alternativt norsk navn>", "latinName": "<latinsk navn>", "type": "staude" eller "ettårig" }
  ]
}

Inkluder 2–3 alternativer i "alternatives" hvis bildet er tvetydig eller planten kan forveksles med andre. Utelat "alternatives" hvis du er sikker på identifikasjonen.`;
}

export function buildSeasonalTipPrompt({
  date,
  season,
  week,
  city,
  plantSummary,
  weatherForecast,
}: {
  date: string;
  season: string;
  week: number;
  city?: string;
  plantSummary?: string;
  weatherForecast?: string;
}): string {
  const location = city ? ` i ${city}` : '';
  const plantPart = plantSummary ? `\n\nKontekst (kun for å forstå hagetypen – ikke nevn enkeltplanter i svaret):\n${plantSummary}` : '';
  const weatherPart = weatherForecast ? `\nVærvarsel denne uken: ${weatherForecast}` : '';
  return `Du er en hjelpsom planteekspert. Skriv nøyaktig 2 korte, generelle setninger på norsk om hva som er viktig å tenke på akkurat nå i ${season.toLowerCase()}${location} (uke ${week}, ${date}).${weatherPart}${plantPart}
Rådet skal gjelde den aktuelle perioden generelt – ikke nevn spesifikke planter ved navn. Svar kun med de 2 setningene – ingen overskrift, ingen innledning, ingen JSON.`;
}

export function buildQuickInfoPrompt(plantName: string): string {
  return `Du er en norsk planteekspert. Gi rask grunnleggende informasjon om planten: ${plantName} ${SOURCES}

Svar KUN med JSON (ingen markdown, ingen forklaringer). JSON-strukturen skal være:
{
  "latinName": "<latinsk navn for beste treff>",
  "type": "staude" eller "ettårig",
  "suggestedStage": "<kort beskrivelse av plantefasen>",
  "notes": "<kort nyttig informasjon>",
  "alternatives": [
    { "name": "<alternativt norsk plantenavn>", "latinName": "<latinsk navn>", "type": "staude" eller "ettårig" }
  ]
}

Inkluder 2–3 alternativer i "alternatives" hvis plantenavnet er tvetydig, generisk (f.eks. "rose", "fiken") eller kan peke på flere ulike arter. Utelat "alternatives" hvis plantenavnet er entydig.`;
}

interface ZoneRecommendationsParams {
  zoneName: string;
  locationName: string;
  isOutdoor: boolean;
  lightCondition: string;
  luxSummer?: number;
  luxWinter?: number;
  windowDirection?: string;
  distanceToWindowM?: number;
  hasGrowLight: boolean;
  hasHeatMat: boolean;
  isRainExposed: boolean;
  city: string;
  today: string;
  tempSummerAvg?: number;
  tempWinterAvg?: number;
}

export function buildZoneRecommendationsPrompt(params: ZoneRecommendationsParams): string {
  const {
    zoneName,
    locationName,
    isOutdoor,
    lightCondition,
    luxSummer,
    luxWinter,
    windowDirection,
    distanceToWindowM,
    hasGrowLight,
    hasHeatMat,
    isRainExposed,
    city,
    today,
    tempSummerAvg,
    tempWinterAvg,
  } = params;

  const lightDesc = buildLightDescription({ lightCondition, luxSummer, luxWinter, windowDirection, distanceToWindowM });

  const tempPart = (tempSummerAvg != null || tempWinterAvg != null)
    ? `\nTemperatur: ${[tempSummerAvg != null ? `~${tempSummerAvg}°C sommer` : null, tempWinterAvg != null ? `~${tempWinterAvg}°C vinter` : null].filter(Boolean).join(' / ')}`
    : '';

  const extras: string[] = [];
  if (hasGrowLight) extras.push('grolys');
  if (hasHeatMat) extras.push('varmematte');
  if (isRainExposed) extras.push('regnutsatt');
  const extrasPart = extras.length > 0 ? `\nEkstra: ${extras.join(', ')}` : '';

  const indoorInstruction = !isOutdoor
    ? `\nDETTE ER EN INNENDØRS SONE. Anbefal KUN stueplanter og inneplanter som egner seg for dyrking innendørs hele året. IKKE anbefal utendørsplanter, grønnsaker, frukt, bær eller planter som krever uteplassering. Tenk: tropiske planter, subtropiske prydplanter, urter til vinduskarm, og lignende inneplanter.`
    : '';

  return `Du er en norsk planteekspert. Anbefal 5–8 planter som trives godt i denne sonen. ${SOURCES}

Dato i dag: ${today}
By: ${city}
Lokasjon: ${locationName} (${isOutdoor ? 'utendørs' : 'innendørs'})
Sone: ${zoneName}
Lysforhold: ${lightDesc}${tempPart}${extrasPart}${indoorInstruction}

${isOutdoor ? `Tenk på klima i ${city}, årstid, og sonens spesifikke forhold. Bland gjerne stauder og ettårige.` : `Tenk på lysforhold, temperatur og luftfuktighet i rommet.`}

Svar KUN med JSON (ingen markdown, ingen forklaringer). JSON-strukturen skal være:
{
  "recommendations": [
    {
      "name": "<norsk plantenavn>",
      "latinName": "<latinsk navn>",
      "type": "staude" eller "ettårig",
      "why": "<kort forklaring på hvorfor den passer akkurat her>"
    }
  ],
  "notes": "<generelle råd for sonen>"
}`;
}

interface PlacementZone {
  name: string;
  lightCondition: string;
  luxSummer?: number;
  luxWinter?: number;
  windowDirection?: string;
  distanceToWindowM?: number;
  hasGrowLight: boolean;
  hasHeatMat: boolean;
  isRainExposed: boolean;
}

interface PlacementLocation {
  name: string;
  isOutdoor: boolean;
  tempSummerAvg?: number;
  tempWinterAvg?: number;
  zones: PlacementZone[];
}

export interface PlantPlacementParams {
  plantName: string;
  latinName?: string;
  plantType: string;
  city: string;
  today: string;
  locations: PlacementLocation[];
}

export function buildPlantPlacementPrompt(params: PlantPlacementParams): string {
  const { plantName, latinName, plantType, city, today, locations } = params;

  const locationsText = locations
    .filter((loc) => loc.zones.length > 0)
    .map((loc) => {
      const tempPart = [
        loc.tempSummerAvg != null ? `~${loc.tempSummerAvg}°C sommer` : null,
        loc.tempWinterAvg != null ? `~${loc.tempWinterAvg}°C vinter` : null,
      ]
        .filter(Boolean)
        .join(' / ');

      const zonesText = loc.zones
        .map((zone) => {
          const lightDesc = buildLightDescription({
            lightCondition: zone.lightCondition,
            luxSummer: zone.luxSummer,
            luxWinter: zone.luxWinter,
            windowDirection: zone.windowDirection,
            distanceToWindowM: zone.distanceToWindowM,
          });
          const extras: string[] = [];
          if (zone.hasGrowLight) extras.push('grolys');
          if (zone.hasHeatMat) extras.push('varmematte');
          if (zone.isRainExposed) extras.push('regnutsatt');
          const extrasStr = extras.length > 0 ? ` | ${extras.join(', ')}` : '';
          return `  - Sone: ${zone.name} | ${lightDesc}${extrasStr}`;
        })
        .join('\n');

      return `Lokasjon: ${loc.name} (${loc.isOutdoor ? 'ute' : 'inne'})${tempPart ? ` | Temp: ${tempPart}` : ''}\n${zonesText}`;
    })
    .join('\n\n');

  return `Du er en norsk planteekspert. Vurder hvilke av disse sonene som passer for planten. ${SOURCES}

Plante: ${plantName}${latinName ? ` (${latinName})` : ''}
Type: ${plantType}
Dato: ${today}
By: ${city}

Tilgjengelige lokasjoner og soner:
${locationsText}

Vurder ALLE sonene for planten basert på lysforhold, temperatur og plantens behov. Ranger fra best egnet til minst egnet.

Svar KUN med JSON (ingen markdown, ingen forklaringer):
{
  "placements": [
    {
      "locationName": "<navn på lokasjon, eksakt som oppgitt>",
      "zoneName": "<navn på sone, eksakt som oppgitt>",
      "fit": "god" eller "ok" eller "dårlig",
      "reason": "<kort forklaring>"
    }
  ],
  "notes": "<generelle råd om hva planten trenger av lys, temperatur og fuktighet>"
}`;
}

export interface DiagnosePlantContext {
  name: string;
  latinName?: string;
  type: 'staude' | 'ettårig';
  status: 'aktiv' | 'dvale';
  locationName: string;
  locationDescription?: string;
  isOutdoor: boolean;
  zoneName: string;
  zoneDescription?: string;
  windowDirection?: string;
  distanceToWindowM?: number;
  luxSummer?: number;
  luxWinter?: number;
  isRainExposed: boolean;
  hasGrowLight?: boolean;
  hasHeatMat?: boolean;
  potSizeLiters?: number;
  inGround?: boolean;
  potDiameterCm?: number;
  potHeightCm?: number;
  tempSummerAvg?: number;
  tempWinterAvg?: number;
  notes?: string;
  lifecycleHistory?: PlantLifecycleEvent[];
  recentLog?: CareLogEntry[];
}

export function buildDiagnosePrompt(today: string, city: string, plantHint?: string, plant?: DiagnosePlantContext, userContext?: string): string {
  const lightLabels: Record<string, string> = { 'full-sol': 'Full sol', halvskygge: 'Halvskygge', skygge: 'Skygge' };

  let plantSection = '';
  if (plant) {
    const latinPart = plant.latinName ? ` (${plant.latinName})` : '';
    const typePart = plant.type === 'staude' ? 'Staude' : 'Ettårig';
    const statusPart = plant.status === 'dvale' ? 'I dvale / vinterhvile' : 'Aktiv / i vekst';
    const luxParts: string[] = [];
    if (plant.luxSummer) luxParts.push(`~${plant.luxSummer} lux sommer`);
    if (plant.luxWinter) luxParts.push(`~${plant.luxWinter} lux vinter`);
    if (plant.windowDirection) luxParts.push(`${plant.windowDirection}-vendt`);
    if (plant.distanceToWindowM) luxParts.push(`${plant.distanceToWindowM} m fra vegg/vindu`);
    if (plant.hasGrowLight) luxParts.push('grolys');
    const lightDesc = luxParts.length > 0 ? luxParts.join(', ') : null;
    const potPart = plant.inGround
      ? 'I bakken (ikke potte)'
      : plant.potSizeLiters
      ? `${plant.potSizeLiters} liter`
      : plant.potDiameterCm && plant.potHeightCm
      ? `Ø${plant.potDiameterCm} cm × ${plant.potHeightCm} cm`
      : plant.potDiameterCm
      ? `Ø${plant.potDiameterCm} cm`
      : 'Ukjent';
    const tempPart = (plant.tempSummerAvg != null || plant.tempWinterAvg != null)
      ? `\nTemperatur: ${[plant.tempSummerAvg != null ? `~${plant.tempSummerAvg}°C sommer` : null, plant.tempWinterAvg != null ? `~${plant.tempWinterAvg}°C vinter` : null].filter(Boolean).join(' / ')}`
      : '';

    const sortedHistory = [...(plant.lifecycleHistory ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    const historyPart = sortedHistory.length > 0
      ? `\nPlantehistorikk:\n${sortedHistory.map((e) => {
          const dateStr = formatLifecycleDate(e.date, e.datePrecision);
          const label = LIFECYCLE_EVENT_LABELS[e.type] ?? e.type;
          const note = e.notes ? ` (${e.notes})` : '';
          return `  - ${dateStr}: ${label}${note}`;
        }).join('\n')}`
      : '';

    const logPart = plant.recentLog && plant.recentLog.length > 0
      ? `\nPleielogg (siste 90 dager):\n${plant.recentLog.map((e) => {
          const fertStr = e.fertilizerName
            ? ` — ${e.fertilizerName}${e.fertilizerRole ? ` [${e.fertilizerRole}]` : ''}`
            : '';
          const noteStr = e.note ? ` ("${e.note}")` : '';
          return `  - ${e.date}: ${e.taskType}${fertStr}${noteStr}`;
        }).join('\n')}`
      : '\nPleielogg: Ingen registrerte gjøremål siste 90 dager.';

    const notesPart = plant.notes ? `\nPlantens egne notater: ${plant.notes}` : '';

    const locDesc = plant.locationDescription ? ` — ${plant.locationDescription}` : '';
    const zoneDesc = plant.zoneDescription ? ` — ${plant.zoneDescription}` : '';
    const heatMatPart = plant.hasHeatMat ? '\n- Varmematte: Ja' : '';

    plantSection = `
Registrert data om planten:
- Navn: ${plant.name}${latinPart}
- Type: ${typePart} · ${statusPart}
- Lokasjon: ${plant.locationName}${locDesc} (${plant.isOutdoor ? 'utendørs' : 'innendørs'})
- Sone: ${plant.zoneName}${zoneDesc}${lightDesc ? `\n- Lys: ${lightDesc}` : ''}${tempPart}
- Regnutsatt: ${plant.isRainExposed ? 'Ja' : 'Nei'}${heatMatPart}
- Potte/jord: ${potPart}${historyPart}${logPart}${notesPart}

Bruk denne informasjonen aktivt i diagnosen — f.eks. kan pleieloggen avsløre overvannings- eller tørkemønster, og lysforholdene kan forklare etiolering eller soppvekst.
`;
  } else if (plantHint) {
    plantSection = `\nBrukerens hint: Dette er sannsynligvis ${plantHint}.\n`;
  }

  const userContextPart = userContext?.trim()
    ? `\nBrukerens egen beskrivelse før analyse: ${userContext.trim()}\n`
    : '';

  return `Du er en norsk planteekspert. Se nøye på bildet og vurder plantens helsetilstand. ${SOURCES}

Dato i dag: ${today}
By: ${city}
${plantSection}${userContextPart}
Analyser bildet objektivt, og ta hensyn til brukerens egen beskrivelse over dersom den er oppgitt. Planten kan se frisk ut — i så fall skal du si det. Vurder om du ser tegn på sykdommer, skadedyr, næringsmangel, overvannings- eller tørkeskader. Hvis planten ser frisk og fin ut, rapporter det.

Svar KUN med JSON (ingen markdown, ingen forklaringer). JSON-strukturen skal være:

Hvis planten er frisk:
{
  "plantGuess": "<norsk navn på planten>",
  "healthy": true,
  "summary": "<kort beskrivelse av hvorfor planten ser frisk ut, og evt. generelle råd>"
}

Hvis planten har et problem:
{
  "plantGuess": "<norsk navn på planten>",
  "healthy": false,
  "diagnosis": "<kort navn på problemet, f.eks. 'Bladminerflue', 'Gråskimmel', 'Kvelstoffmangel'>",
  "cause": "<kort forklaring på årsaken>",
  "treatment": ["<behandlingssteg 1>", "<behandlingssteg 2>", "<eventuelt flere>"],
  "prevention": "<konkrete råd for å forebygge problemet fremover>",
  "severity": "<én av: mild, moderat, alvorlig>"
}

Viktig: Kun dette første svaret skal være JSON. Hvis brukeren stiller oppfølgingsspørsmål, svar med vanlig norsk tekst — ikke JSON.`;
}

const TASK_TYPE_LABELS_NO: Record<string, string> = {
  vanning: 'vanning',
  gjødsling: 'gjødsling',
  ompotting: 'ompotting',
  hypping: 'hypping',
  sprøyting: 'bladdusj',
  beskjæring: 'beskjæring',
};

export interface DailySummaryParams {
  today: string;
  todayDayName: string;
  todayByLocation: {
    name: string;
    isOutdoor: boolean;
    tasks: { plantName: string; type: string; daysOverdue: number }[];
  }[];
  upcomingByDay: {
    date: string;
    dayName: string;
    tasks: { plantName: string; type: string; locationName: string }[];
  }[];
}

export function buildDailySummaryPrompt(params: DailySummaryParams): string {
  const { today, todayDayName, todayByLocation, upcomingByDay } = params;

  const indoorLocs = todayByLocation.filter((l) => !l.isOutdoor && l.tasks.length > 0);
  const outdoorLocs = todayByLocation.filter((l) => l.isOutdoor && l.tasks.length > 0);

  function formatTasks(tasks: { plantName: string; type: string; daysOverdue: number }[]) {
    return tasks
      .map((t) => `${t.plantName} (${TASK_TYPE_LABELS_NO[t.type] ?? t.type}${t.daysOverdue > 0 ? `, ${t.daysOverdue}d sent` : ''})`)
      .join(', ');
  }

  const todaySection = [
    indoorLocs.length > 0
      ? `Inne:\n${indoorLocs.map((l) => `- ${l.name}: ${formatTasks(l.tasks)}`).join('\n')}`
      : null,
    outdoorLocs.length > 0
      ? `Ute:\n${outdoorLocs.map((l) => `- ${l.name}: ${formatTasks(l.tasks)}`).join('\n')}`
      : null,
  ]
    .filter(Boolean)
    .join('\n\n');

  const upcomingSection =
    upcomingByDay.length > 0
      ? upcomingByDay
          .map(
            (d) =>
              `${d.dayName} ${d.date}:\n${d.tasks
                .map((t) => `- ${t.locationName}: ${t.plantName} (${TASK_TYPE_LABELS_NO[t.type] ?? t.type})`)
                .join('\n')}`
          )
          .join('\n')
      : 'Ingen kommende oppgaver de neste 3 dagene.';

  const locationNames = [...new Set(todayByLocation.map((l) => l.name))];

  return `Du er en norsk hageassistent. Lag et kort daglig sammendrag basert på disse planteoppgavene.

Dato i dag: ${today} (${todayDayName})

OPPGAVER I DAG:
${todaySection || 'Ingen oppgaver i dag.'}

KOMMENDE (neste 3 dager):
${upcomingSection}

Regler:
- Vanning er viktig å gjøre på riktig dag — ikke anbefal å utsette den.
- Andre oppgaver (gjødsling, beskjæring, hypping, ompotting, bladdusj) kan gjerne samles til "rundedager".
- Hold det knapp — maks 1–2 setninger per lokasjon/gruppe. Ingen unødvendige innledninger.
- Skriv uformell, hjelpsom norsk.
- "byLocation" skal inneholde nøyaktig disse lokasjonsnøklene (kun de med oppgaver i dag): ${locationNames.map((n) => `"${n}"`).join(', ') || 'ingen'}.
- "indoor" og "outdoor" er overordnet sammendrag for henholdsvis inne- og uteplanter (null hvis ingen oppgaver).
- "upcoming" er en setning om hva som kommer de neste dagene (null hvis ingenting).

Svar KUN med JSON (ingen markdown):
{
  "byLocation": { ${locationNames.map((n) => `"${n}": "..."`).join(', ')} },
  "indoor": "..." eller null,
  "outdoor": "..." eller null,
  "upcoming": "..." eller null
}`;
}
