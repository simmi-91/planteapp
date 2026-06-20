# Planlagte funksjoner

Rekkefølgen reflekterer avhengigheter: arkitekturendringer bør gjøres tidlig
siden de påvirker mange filer. Netatmo og planteanbefalinger bygger på
sone-utvidelsene.

---

## ~~1. growthStage → status (arkitekturmigrering)~~ ✓ FERDIG

**Motivasjon:** Den faste enumen `frø | spire | ungplante | voksen | blomstring | frøsetting`
er for ettårig/frøsåings-sentrert og gir liten verdi for kjøpte stauder,
løker og inneplanter. Livssyklushistorikken (`lifecycleHistory`) dekker
allerede milepælene bedre og gir AI mer kontekst enn et enkelt stadie.

### Datamodell

Erstatt `growthStage: GrowthStage` med `status: 'aktiv' | 'dvale'` på `Plant`.
- `'aktiv'` — planten er i vekst/aktiv sesong (default)
- `'dvale'` — flerårig i vinterdvale

Arkivering (ferdig for sesongen) dekkes allerede av `archivedAt`.

Migrering av eksisterende data: alle nåværende `growthStage`-verdier → `status: 'aktiv'`.

### Nye lifecycle-hendelsestyper

Legg til i `PlantLifecycleEventType`:
- `'dvale'` — "Gikk i dvale"
- `'vekststart'` — "Vekststart / ut av dvale"

Disse erstatter den automatiske loggingen som i dag trigges av stadiebytte.

### UI-endringer

- Fjern `StageSelector`-komponenten
- Fjern "Er planten klar for neste stadium?"-banneret på detaljsiden
- Erstatt med en enkel statusknapp: **"Sett i dvale"** / **"Aktiver"**
  - Logger automatisk `dvale`- eller `vekststart`-hendelse i lifecycleHistory
  - For ettårige (`type: 'ettårig'`) vises ikke dvale-knappen
- Fjern `stadiesjekk` som oppgavetype (ikke lenger meningsfullt uten stadier)
  eller behold som manuell påminnelse uten automatikk

### Filer som påvirkes

`types/index.ts`, `store/plantsStore.ts`, `gemini/prompts.ts`,
`app/planter/[id]/page.tsx`, `app/planter/[id]/rediger/page.tsx`,
`app/planter/ny/page.tsx`, `app/planter/page.tsx`, `app/planter/arkiv/page.tsx`,
`components/plants/StageSelector.tsx`, `components/plants/GeminiPlanDisplay.tsx`,
`lib/utils/stages.ts`, alle `TASK_LABELS`/`TASK_BADGE_STYLES`-maps,
`lib/data/db.ts` (seed-data)

---

## ~~2. Sone-utvidelser~~ ✓ FERDIG

**Motivasjon:** Mer presis romlig data gjør AI-råd og planteanbefalinger
bedre. Kombinasjonen av vinduretning, avstand og lux-målinger er mer
informativ enn den nåværende `lightCondition`-enumen.

### Ny data på `Zone`

```ts
windowDirection?: 'N' | 'NØ' | 'Ø' | 'SØ' | 'S' | 'SV' | 'V' | 'NV'
distanceToWindowM?: number      // avstand til nærmeste vindu i meter
luxSummer?: number              // lux mai–sept, fra ekstern lux-app
luxWinter?: number              // lux okt–april, fra ekstern lux-app
```

`lightCondition`-feltet beholdes som fallback men nedprioriteres i AI-prompten
når lux-verdier finnes.

### UI

Utvid sone-editor i innstillinger med disse feltene.
Vis referansetabell ved lux-input:

| Lux | Beskrivelse |
|---|---|
| < 500 | Dypt skygge |
| 500–2 500 | Halvskygge |
| 2 500–10 000 | Lyst, indirekte sol |
| > 10 000 | Direkte sol |

### Gemini-prompten

Bytt ut `lightCondition`-streng med rikere beskrivelse når data finnes:
```
Lysforhold: ~8 000 lux sommer / ~400 lux vinter, SØ-vendt vindu, 1,5 m avstand
```

---

## ~~3. Netatmo-integrasjon~~ ✓ FERDIG

**Motivasjon:** Automatisk temperaturdata per rom er mer presist enn
manuelle estimater, og gjør fremtidige AI-råd sesongbevisste.

### Arkitektur

Netatmo kobles på lokasjonsnivå (ett rom = én Netatmo-modul).
Temperatur arves av alle soner i rommet.

Nytt felt på `Location`:
```ts
netatmoModuleId?: string    // ID til Netatmo-innemodulen for dette rommet
```

Ny innstilling i `AppSettings`:
```ts
netatmoDeviceId?: string    // MAC-adresse til Netatmo-basestasjonen
netatmoAccessToken?: string // OAuth2-token (lagres lokalt, ikke i git)
```

### Data som hentes

Fra Netatmo-APIet (`GET /api/getmeasure`):
- Historiske daglige temperaturer siste 12 måneder
- Beregn sesongsnitt: sommer (mai–sept) og vinter (okt–april)
- Cache resultater på lokasjonsnivå med tidsstempel

Cachen oppdateres manuelt (knapp i innstillinger) eller automatisk
ved åpning av appen (maks én gang per uke).

### OAuth2-flyt

Netatmo bruker OAuth2 med authorization code flow.
Siden appen kjører lokalt (ikke i skyen), kan redirect-URI peke til
`localhost` eller en fast lokal adresse.

### Filer

Ny side: `app/innstillinger/netatmo/page.tsx`
Ny util: `lib/netatmo/client.ts`
Oppdater: `types/index.ts` (Location, AppSettings), `lib/data/db.ts`

---

## ~~4. Planteanbefalinger per sone~~ ✓ FERDIG

**Forutsetter:** Sone-utvidelser (steg 2) og gjerne Netatmo (steg 3).

### Flyt

1. Brukeren åpner en sone i innstillingene
2. Trykker "Hva kan vokse her?" (eller tilsvarende)
3. Gemini får sone-data (lux sommer/vinter, temp sommer/vinter,
   grolys, varmematte, vinduretning, avstand) og returnerer:

```json
{
  "recommendations": [
    {
      "name": "Fredspalmlilje",
      "latinName": "Spathiphyllum wallisii",
      "type": "staude",
      "why": "Tåler lavt vinterlys godt..."
    }
  ],
  "notes": "Vinterlyset er begrensende faktor — unngå krevende solplanter."
}
```

4. Resultatet vises i en liste under sonen, med mulighet til å legge til
   en anbefalt plante direkte i samlingen

---

## ~~5. Sykdomsdiagnostisering~~ ✓ FERDIG

Uavhengig av øvrige endringer. Egen side `/diagnose`.

### Flyt

1. Brukeren tar/laster opp bilde av syk plante
2. Gemini analyserer og returnerer diagnose
3. Appen sjekker om gjette plantenavn matcher noe i samlingen
4. Brukeren bekrefter plante (eller velger annen) → loggfør hendelse
   i `lifecycleHistory` + tilbud om å regenerere pleieplan

### Gemini-respons

```json
{
  "plantGuess": "Tomat",
  "diagnosis": "Bladminerflue",
  "cause": "Skadedyr som lever inne i bladet",
  "treatment": ["Fjern angrepne blader", "Bruk insektsåpe"],
  "prevention": "God luftsirkulasjon, unngå overgjødsling med nitrogen",
  "severity": "mild | moderat | alvorlig"
}
```

### Plassering i appen

Tilgjengelig fra forsiden (eget kort eller knapp) og fra navigasjon.
Ikke knyttet til en spesifikk plante ved start.

---

## ~~6. Fullfør oppgaver tidlig ("Gjør nå")~~ ✓ FERDIG

Uavhengig av øvrige endringer. På plantedetaljsiden.

### Flyt

1. Velg oppgavetype fra dropdown (default: `vanning`)
2. Trykk **"Gjør nå"**
3. Valgfri merknad via CheckInDialog (samme som ved vanlig fullføring)
4. `completedAt` settes til i dag; neste oppgave beregnes fra i dag

Hvis det allerede finnes en aktiv (ikke fullført) oppgave av samme type
for denne planten: den eksisterende fullføres i stedet for å opprette ny.
