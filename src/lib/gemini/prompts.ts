import { GrowthStage, Fertilizer } from '@/lib/types';

interface CarePlanParams {
  name: string;
  latinName?: string;
  type: 'staude' | 'ettårig';
  stage: GrowthStage;
  today: string;
  locationDesc: string;
  zoneDesc: string;
  lightCondition: string;
  isRainExposed: boolean;
  potSizeLiters?: number;
  city: string;
  fertilizers?: Fertilizer[];
}

export function buildCarePlanPrompt(params: CarePlanParams): string {
  const {
    name,
    latinName,
    type,
    stage,
    today,
    locationDesc,
    zoneDesc,
    lightCondition,
    isRainExposed,
    potSizeLiters,
    city,
    fertilizers,
  } = params;

  const latinPart = latinName ? ` (${latinName})` : '';
  const potPart = potSizeLiters
    ? `Pottestørrelse: ${potSizeLiters} liter.`
    : 'Ingen potte (i jord eller ukjent).';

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

  return `Du er en norsk hageekspert. Lag en detaljert pleieplan for følgende plante.

Plante: ${name}${latinPart}
Type: ${type}
Vekststadium: ${stage}
Dato i dag: ${today}
By: ${city}
Lokasjon: ${locationDesc}
Sone: ${zoneDesc}
Lysforhold: ${lightCondition}
Regnutsatt: ${isRainExposed ? 'Ja' : 'Nei'}
${potPart}${fertPart}

Svar KUN med JSON (ingen markdown, ingen forklaringer). JSON-strukturen skal være:
{
  "wateringIntervalDays": <heltall, dager mellom vanning>,
  "wateringNotes": "<veiledning for vanning>",
  "fertilizingIntervalDays": <heltall, dager mellom gjødsling>,
  "fertilizingRecommendedType": "<anbefalt gjødseltype>",
  "fertilizingDosageNote": "<dosering og bruksveiledning>",
  "repottingDates": ["<ISO-dato>", ...],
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
              `- ${l.date}: ${l.plantName}${l.fertilizerName ? ' — ' + l.fertilizerName : ''}${l.note ? ' ("' + l.note + '")' : ''}`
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

  return `Du er en norsk hageekspert. Gi en gjødslingsanbefaling for en potte med flere planter.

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
  return `Du er en norsk planteekspert. Se på bildet og identifiser planten.

Dato i dag: ${today}
By: ${city}

Svar KUN med JSON (ingen markdown, ingen forklaringer). JSON-strukturen skal være:
{
  "name": "<norsk plantenavn>",
  "latinName": "<latinsk navn>",
  "type": "staude" eller "ettårig",
  "suggestedStage": "<ett av: frø, spire, ungplante, voksen, blomstring, frøsetting>",
  "suggestedPlacement": "<anbefalt plassering>",
  "notes": "<nyttige merknader>"
}`;
}

export function buildQuickInfoPrompt(plantName: string): string {
  return `Du er en norsk planteekspert. Gi rask grunnleggende informasjon om planten: ${plantName}

Svar KUN med JSON (ingen markdown, ingen forklaringer). JSON-strukturen skal være:
{
  "latinName": "<latinsk navn>",
  "type": "staude" eller "ettårig",
  "suggestedStage": "<ett av: frø, spire, ungplante, voksen, blomstring, frøsetting>",
  "notes": "<kort nyttig informasjon>"
}`;
}
