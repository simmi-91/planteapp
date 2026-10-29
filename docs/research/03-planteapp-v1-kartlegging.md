# Kartlegging av planteapp v1

**Kilde:** `/home/elin/_server_/planteapp` (kun lest, ingenting er endret)
**Dato:** 2026-10-28
**Stack:** Next.js 16.2.9 (App Router, Turbopack), React 19.2.4, zustand 5, shadcn (base-ui), Tailwind 4, sharp, lucide-react
**Historikk:** 44 commits fra 2026-06-15 til 2026-08-27 (mest aktivt 21. juni–2. juli og 18.–27. august). Remote: `github.com:simmi-91/planteapp`.

> Linjereferanser er relative til `src/` om ikke annet er oppgitt. `.env` finnes (80 byte, inneholder `GEMINI_API_KEY` ifølge koden). Innholdet er ikke lest.

---

## 0. Sammendrag

- v1 er en **AI-drevet pleieapp** uten egen plantedatabase. Hver plante får en pleieplan generert av **Gemini**, og ut fra den lager appen oppgaver (vanning, gjødsling, ompotting, hypping, bladdusj, beskjæring, vekk fra dvale).
- Appen er laget for **balkong og ute i tillegg til inne**. Den har ettårig/staude, regnutsatte soner, hypping, herding og potter med flere planter, og et **detaljert gjødselregister**. Det er her den skiller seg mest fra Planta.
- Lagring: **JSON-filer på disk** (`data/plants.json`, `tasks.json`, `settings.json`) og bilder i `data/images/`. Zustand-storene ligger bare i minnet, uten persist. localStorage brukes bare til UI-valg og cache.
- **Største ytelsesproblemer:**
  1. Kamerabilder i full oppløsning (12 MP) vises som små miniatyrer.
  2. Appen kjører sannsynligvis i `next dev` på port 3001.
  3. Hver avkryssing venter på flere nettverkskall etter hverandre, og hver forespørsel leser og skriver hele JSON-filer.

---

## 1. Dokumentasjon, kjøring og drift

| Fil | Innhold |
|---|---|
| `README.md` | Standard create-next-app-tekst. Ingen egen dokumentasjon. |
| `TODO.md` | Seks planlagte funksjoner, alle markert ✓ FERDIG: growthStage→status, utvidede soner (lux/vindu), Netatmo, planteanbefalinger per sone, sykdomsdiagnose og «Gjør nå». |
| `CLAUDE.md` / `AGENTS.md` | «Ikke commit uten eksplisitt beskjed» og «Next.js 16 har breaking changes, les `node_modules/next/dist/docs`». |
| `package.json` | `dev: next dev -p 3001`, `build: next build`, `start: next start`. |
| `next.config.ts` | Tom konfigurasjon. Ingen `images`, ingen `output: 'standalone'`. |
| `.github/workflows/deploy.yml` | Ved push til main: bygger med pnpm på Actions, kopierer `.next/` med scp til server, kjører `pnpm install --prod` og starter `pm2 … npm start -- -p 8031`. Har helsesjekk og automatisk rollback. |
| `scripts/rollback.sh` | Manuell rollback fra `app_old` med pm2-restart på port 8031. |
| `data/` | 29 MB totalt. `plants.json` 156 KB (90 planter, 87 aktive), `tasks.json` 88 KB (425 oppgaver: 141 åpne og 284 fullførte), `settings.json` 14 KB, `tasks.json.bak` 76 KB og `images/` med 36 WebP-bilder på til sammen 29 MB. Mappen er ignorert i git. |
| `data_from_live/` | Tom mappe. |
| `.next/` | 543 MB. Inneholder **både** en prod-build (`BUILD_ID`, 27. aug 16:12) og `.next/dev` (521 MB) med `logs/next-development.log` (1,4 MB, oppdatert 27. aug 16:16, siste tidsstempel 244:56 t, altså over 10 døgn sammenhengende dev-server). |
| `.claude/worktrees/` | Fem gamle agent-worktrees fra 20. juni. |

**Hvordan kjøres den?** Det finnes to spor:
- **Prod-spor:** GitHub Actions → `next start` via pm2 på port **8031** på en ekstern server.
- **Lokalt spor:** `next dev -p 3001`.

Brukeren beskriver appen som kjørende på port **3001**, og det er dev-scriptet. Dev-loggen viser at dev-serveren har gått i over ti døgn med nettleserlogger som strømmer inn (7 621 `Browser LOG`-linjer). Det tyder sterkt på at appen brukes daglig i **dev-modus**.

---

## 2. Ruter og sider

| Rute | Fil | Linjer | Innhold |
|---|---|---|---|
| `/` | `app/page.tsx` | 1112 | Hjem med fanene «I dag» og «Kommende», værstripe, AI-sesongtips, AI-dagsoversikt, samle-knapper, seksjoner for gjødsling/vanning/annet/ferie og sortering etter oppgave, plante eller plass |
| `/planter` | `app/planter/page.tsx` | 861 | Planteliste med søk, filter, 6 sorteringer, 3 visninger, valgmodus og masseregistrering |
| `/planter/ny` | `app/planter/ny/page.tsx` | 545 | Ny plante: foto→gjenkjenning, navn→hurtiginfo, AI-pleieplan |
| `/planter/[id]` | `app/planter/[id]/page.tsx` | 1326 | Detaljside: bilde og galleri, plassering, status (dvale), ferie, neste oppgaver, plan, historikk, «Gjør nå», logg, dupliser, arkiver, slett, «Hvor kan den stå?» |
| `/planter/[id]/rediger` | `app/planter/[id]/rediger/page.tsx` | 469 | Rediger plante og regenerer plan |
| `/planter/arkiv` | `app/planter/arkiv/page.tsx` | 280 | Arkiverte planter med søk, filter og gjenoppretting |
| `/diagnose` | `app/diagnose/page.tsx` | 805 | Sykdomsdiagnose fra bilde med chat |
| `/logg` | `app/logg/page.tsx` | 194 | Alle fullførte oppgaver gruppert per dag, med filter |
| `/innstillinger` | `app/innstillinger/page.tsx` | 32 | Meny |
| `/innstillinger/lokasjoner` | `…/lokasjoner/page.tsx` | 914 | Rom og soner, lux, vindu, «Hva kan vokse her?» |
| `/innstillinger/potter` | `…/potter/page.tsx` | 284 | Potter med CRUD og ferie-bryter |
| `/innstillinger/gjodsel` | `…/gjodsel/page.tsx` | 467 | Gjødselregister med CRUD |
| `/innstillinger/app` | `…/app/page.tsx` | 154 | By, standard snooze-dager og valg av Gemini-modell |
| `/innstillinger/netatmo` | `…/netatmo/page.tsx` | 387 | Netatmo-token, moduler og temperaturhistorikk |

**API-ruter** (`app/api/`):

| Rute | Hva den gjør |
|---|---|
| `plants`, `plants/[id]` | GET/POST/PUT/DELETE. Leser og skriver hele `plants.json`. |
| `plants/[id]/photo` | POST: `sharp → webp q85` **uten nedskalering**. Gammelt bilde flyttes til `photoHistory`. |
| `tasks`, `tasks/[id]` | GET/POST (også som array)/PUT/DELETE. Leser og skriver hele `tasks.json`. |
| `settings` | GET/PUT. Hele `settings.json`, inkludert Netatmo-tokens. |
| `gemini` | Proxy til `generativelanguage.googleapis.com` som holder API-nøkkelen på serveren. |
| `weather` | Geokoding via Open-Meteo. Henter fra met.no for Norden og ellers fra Open-Meteo, 7 dager. |
| `images/[filename]` | Leser bildefil fra disk med `Cache-Control: immutable`. |

---

## 3. A) Funksjonskart

Vurderingene gjelder hva som bør bli med i v2 og hvorfor.

### 3.1 Kjernefunksjoner (på nivå med Planta)

| # | Funksjon | Beskrivelse | Hvor | Status | Vurdering |
|---|---|---|---|---|---|
| 1 | Dagens gjøremål | Forfalte og dagens oppgaver. Bare den eldste åpne oppgaven per plante og type vises. Sortering etter oppgave, plante eller plass, valgfritt med fullførte. | `app/page.tsx:372-418`, `:621-640` | Ferdig | **Ta med.** Dette er hovedskjermen. |
| 2 | Kommende 7 dager | Oppgaver per dag fremover, inkludert snooze-justert dato | `app/page.tsx:519-543` | Ferdig | **Ta med.** |
| 3 | Gjentakende oppgaver | Vanning, gjødsling og bladdusj gjentas (neste forfall regnes ut fra planen og sesongjustering). Ompotting, hypping og beskjæring er engangsdatoer fra planen. | `lib/store/tasksStore.ts:15-34`, `:113-175`, `:276-332` | Ferdig | **Ta med**, men flytt logikken til serveren. |
| 4 | Utsett (snooze) | 1–3 dager eller egendefinert, med notat. Sletting av oppgave ligger her også. | `tasksStore.ts:233`, `components/tasks/SnoozeDialog.tsx` | Ferdig | **Ta med.** |
| 5 | Fullfør med notat og dato | Kort trykk fullfører. Langt trykk åpner CheckInDialog (notat, dato, gjødselvalg). | `components/tasks/TaskCard.tsx:80-100`, `lib/hooks/useLongPress.ts:9`, `components/tasks/CheckInDialog.tsx:64` | Ferdig | **Ta med.** Mønsteret med kort/langt trykk er godt. |
| 6 | Angre fullføring | Fjerner fullføringen og sletter den automatisk opprettede neste oppgaven | `tasksStore.ts:196-231` | Ferdig | **Ta med.** |
| 7 | «Gjør nå» | Registrer stell utenom planen fra plantesiden | `app/planter/[id]/page.tsx:262`, `tasksStore.ts:177` | Ferdig | **Ta med.** |
| 8 | Planteliste | Søk, filter (inne/ute/ferie/mangler plan/dvale/rom), 6 sorteringer, visningene liste/fliser/mini, valgene lagres | `app/planter/page.tsx:74-330` | Ferdig | **Ta med.** |
| 9 | Plantedetalj | All info om planten samlet på én side | `app/planter/[id]/page.tsx` | Ferdig, men 1 326 linjer i én komponent | **Ta med**, delt opp i mindre komponenter. |
| 10 | Legg til og rediger plante | Skjema med søkbar lokasjons-, sone- og pottevelger | `app/planter/ny/page.tsx`, `rediger/page.tsx`, `components/plants/*Combobox.tsx`, `PotSelector.tsx` | Ferdig | **Ta med.** |
| 11 | Rom og soner | Lokasjon (inne/ute) med soner (lysforhold, regnutsatt, grolys, varmematte) | `app/innstillinger/lokasjoner/page.tsx` | Ferdig | **Ta med.** |
| 12 | Bilder og galleri | Profilbilde, bildehistorikk med dato og lightbox | `api/plants/[id]/photo/route.ts:8-40`, `planter/[id]/page.tsx:566-593`, `:1052` | Ferdig, men uten nedskalering | **Ta med**, med miniatyrer. |
| 13 | Pleielogg | Alle fullførte oppgaver per dag, med filter på vanning/gjødsling/annet | `app/logg/page.tsx:37-130` | Ferdig, uten paginering | **Ta med.** |
| 14 | Plantejournal (livssyklus) | Hendelser som sådd, kjøpt, plantet ut, ompottet, høstet, diagnostisert, friskmeldt, dvale og egne typer | `lib/types/index.ts:5-21`, `components/plants/LifecycleHistoryEditor.tsx`, `EventTypeCombobox.tsx`, `planter/[id]/page.tsx:284`, `:595` | Ferdig | **Ta med.** Dette er journalen. |
| 15 | Arkiv | Arkiver planter med notat (f.eks. ettårige etter sesongen) og gjenopprett | `lib/store/plantsStore.ts:54`, `app/planter/arkiv/page.tsx` | Ferdig | **Ta med.** |
| 16 | Plantegjenkjenning | Foto (kamera eller fil) → Gemini gir navn, latinsk navn, type og 2–3 alternativer. Kan også lese tekst på **frøposer**. | `app/planter/ny/page.tsx:181-213`, `lib/gemini/prompts.ts:290` | Ferdig | **Ta med.** |
| 17 | Sykdomsdiagnose | Foto og hint → diagnose (alvorlighetsgrad, årsak, behandling, forebygging) → **chat med flere runder** → lagres som `diagnostisert`/`friskmeldt` i plantejournalen. Får med plantens kontekst og 90 dagers logg. | `app/diagnose/page.tsx:186-330`, `:703`, `lib/store/diagnoseStore.ts`, `prompts.ts:545` | Ferdig | **Ta med.** Bedre enn Planta fordi den kjenner planten. |
| 18 | AI-pleieplan | Gemini lager vann- og gjødselintervall, gjødseltype og dose, datoer for ompotting, hypping og beskjæring, bladdusj, herding, **årsplan per måned** og **sesongjusterte intervaller** | `prompts.ts:54-210`, `ny/page.tsx:110`, `rediger/page.tsx:88`, `components/plants/GeminiPlanDisplay.tsx:157-181` | Ferdig | **Ta med**, men vurder å kombinere med en strukturert plantedatabase for grunnverdier og validere svaret mot et skjema. |
| 19 | Dvale og vekk-opp | Status aktiv/dvale med dato for å vekke planten. Datoen foreslås fra årsplanen. Når vekk-opp-oppgaven fullføres, aktiveres planten og oppgavene genereres på nytt. | `planter/[id]/page.tsx:154-180`, `lib/utils/plan.ts:13`, `tasksStore.ts:164-174` | Ferdig | **Ta med.** |

### 3.2 Tilleggsfunksjoner (utover det Planta typisk har)

| # | Funksjon | Beskrivelse | Hvor | Status | Vurdering |
|---|---|---|---|---|---|
| T1 | **Gjødselregister** | Egne gjødseltyper med type, sammensetning, NPK, rolle (hovednæring/biostimulant/jordforbedrer/supplement/kalsium), frigjøringshastighet, minste intervall, dose, bruk, «best for», «unngå for», advarsler og aktiv/inaktiv. Seedet med 8 reelle produkter. | `lib/types/index.ts:64-81`, `app/innstillinger/gjodsel/page.tsx`, `lib/data/db.ts:49-187` | Ferdig | **Ta med.** Sterkeste differensiator. AI-en får faktisk gjødselbeholdningen som kontekst. |
| T2 | Anbefalt gjødsel ved avkryssing | CheckInDialog forhåndsvelger planens anbefalte gjødsel eller standardgjødselen. Gjødsellisten er gruppert på type. | `components/tasks/CheckInDialog.tsx:72-84`, `lib/utils/fertilizer.ts:4` | Ferdig, men skjør | **Ta med**, men la planen referere til gjødsel-id i stedet for å matche fritekst mot navn. |
| T3 | **Vannkanne-modus** | Velg hvilken flytende gjødsel som er i kanna. Da gjødsler og vanner ett trykk samtidig. | `components/tasks/WateringCanSelector.tsx:27`, `TaskCard.tsx:78-89` | Ferdig | **Ta med.** Matcher hvordan man faktisk jobber. |
| T4 | Gjødsling teller som vanning | Avkryssing for «vannet også» ved gjødsling | `CheckInDialog.tsx:84`, `app/page.tsx:482-498` | Ferdig | **Ta med.** |
| T5 | **Potter som egen entitet** | Navngitte potter med volum og sone. Flere planter per potte. Gjødsling grupperes per potte, med AI-råd for hele potta. | `types:55-62`, `app/innstillinger/potter/page.tsx`, `components/tasks/PotFertilizingGroup.tsx:78-140`, `prompts.ts:211` | Ferdig | **Ta med.** Viktig for balkongkasser og samplanting. AI-rådet per potte kan vurderes. |
| T6 | **Ferie og vanningssystem** | Merk potte eller plante som «på ferie/vanningssystem». Vanningsoppgavene samles da i en egen sammenslått seksjon. Når modusen slås av, fullføres åpne vanninger. | `components/tasks/VacationSection.tsx:17`, `potter/page.tsx:107`, `planter/[id]/page.tsx:123-151`, `app/page.tsx:420-429` | Ferdig | **Ta med.** Enkelt og nyttig. |
| T7 | **Samle oppgaver** | Oppdager når samme type oppgave (gjødsling, ompotting, …) er spredt over flere av de neste dagene og tilbyr «Samle gjødsling til fredag (5 oppgaver)» eller «Gjør i dag» | `app/page.tsx:548-618`, `components/tasks/DailySummaryCard.tsx` | Ferdig | **Ta med.** Unik og svært praktisk, og trenger ikke AI. |
| T8 | AI-dagsoversikt | Gemini oppsummerer dagens og de neste tre dagenes oppgaver per lokasjon. Caches i 30 min. | `app/page.tsx:248-370`, `prompts.ts:672`, `DailySummaryCard.tsx` | Ferdig | **Vurder.** Koster et AI-kall og ventetid. Mye av dette kan genereres deterministisk. |
| T9 | AI-sesongtips | To setninger om hva som er viktig nå, ut fra årstid, by og vær | `app/page.tsx:170-229`, `prompts.ts:311` | Ferdig | **Vurder/dropp.** Lav verdi i forhold til kostnaden. |
| T10 | **Værvarsel** | 7 dager fra met.no (Norden) eller Open-Meteo, vist som stripe på hjemskjermen og sendt med som kontekst til AI | `app/api/weather/route.ts`, `lib/weather/client.ts`, `app/page.tsx:152-168` | Ferdig | **Ta med** og bruk det mer, f.eks. frostvarsel for uteplanter og «regn i dag – hopp over vanning» for regnutsatte soner. |
| T11 | Netatmo-temperatur per rom | Kobler en Netatmo-modul til en lokasjon, henter 12 måneder med døgntemperatur og regner ut snitt for sommer og vinter, som brukes i prompts | `lib/netatmo/client.ts`, `app/innstillinger/netatmo/page.tsx:82`, `:111-148` | **Delvis.** Access token limes inn manuelt (ingen OAuth og ingen refresh). Kallene går fra nettleseren, cachen ligger i localStorage og tokens lagres i `settings.json`. | **Vurder.** Nisje. Krever ordentlig OAuth og kall fra serveren hvis den skal bli med. |
| T12 | Lysdata per sone | Vindusretning, avstand til vindu og **lux sommer/vinter** (tastes inn fra en ekstern lux-app) | `types:30-42`, `lokasjoner/page.tsx:102-294`, `prompts.ts:41` | Ferdig (manuell inntasting, ingen innebygd lysmåler) | **Ta med.** En innebygd lysmåler via kamera eller sensor er en naturlig ny funksjon. |
| T13 | «Hva kan vokse her?» | AI-anbefalinger per sone ut fra lux, temperatur, grolys, varmematte og vindusretning. Viser Wikipedia-bilde og lar deg legge planten rett inn. | `lokasjoner/page.tsx:316-350`, `:432`, `prompts.ts:368`, `components/plants/PlantThumbnail.tsx` | Ferdig | **Vurder.** Morsom, men brukes sjelden. |
| T14 | «Hvor kan den stå?» | AI vurderer alle dine soner og rangerer dem for én bestemt plante | `planter/[id]/page.tsx:315-370`, `prompts.ts:456` | Ferdig | **Ta med.** Nyttig ved innkjøp og flytting. |
| T15 | Masseregistrering | Velg flere planter i listen og registrer samme stell på alle | `app/planter/page.tsx:162-205` | Ferdig, men tregt (sekvensielle kall) | **Ta med**, med et batch-endepunkt. |
| T16 | «Sist stelt»-ikoner | Små fargede ikoner på plantekort for stell i dag (farget) eller i går (grått) | `app/planter/page.tsx:286-330` | Ferdig | **Ta med.** |
| T17 | Dupliser plante | Kopi med eller uten historikk og logg | `planter/[id]/page.tsx:210-260` | Ferdig, men med feil: kopien **deler bildefil**, og sletter du den ene, slettes bildet til den andre (`api/plants/[id]/route.ts:33-37`) | **Vurder.** Nyttig for frøsåing i flere potter. |
| T18 | Utendørs og grønnsaker | Ettårig eller staude, regnutsatt sone, hypping, herdeplan, høsting, «plantet ut», direktesådd | `types:28`, `:128`, `prompts.ts` | Ferdig i datamodellen | **Ta med.** Planta er nesten bare for inneplanter. |
| T19 | AI-kontekst fra egen historikk | Pleieloggen for de siste 90 dagene, livssyklus og notater sendes med når planen regenereres og ved diagnose | `prompts.ts:100-120`, `diagnose/page.tsx:186-250` | Ferdig | **Ta med.** |
| T20 | Valg av Gemini-modell | Brukeren kan legge til og velge modell-id | `app/innstillinger/app/page.tsx:66`, `settingsStore.ts:167-193` | Ferdig | **Dropp i UI.** Bør være serverkonfigurasjon. |
| T21 | Animasjoner og UU | Fullførte rader dimmes og kollapser (`useExitingList`). aria-labels finnes overalt. | `lib/hooks/useExitingList.ts:46`, `TaskCard.tsx:102-111` | Ferdig | **Ta med** UU. Gjør animasjonene enklere, f.eks. med transform eller opacity. |
| T22 | CI/CD med rollback | GitHub Actions → scp → pm2 med helsesjekk og automatisk rollback | `.github/workflows/deploy.yml`, `scripts/rollback.sh` | Ferdig | **Ta med**, og bruk prod-builden lokalt også. |

### 3.3 Hva v1 *ikke* har (sammenlignet med Planta)

- **Push-varsler.** Ingen service worker, PWA-manifest eller notifikasjoner. Påminnelser finnes bare som en liste i appen.
- **Plantedatabase.** Alt kommer fra AI per plante, så det finnes ingen bla- eller søkbar katalog.
- **Innebygd lysmåler.** Lux tastes inn manuelt.
- **Brukere og autentisering.** API-et er helt åpent.
- **Synk mellom flere enheter.** Den ene serverfila er sannheten. Det fungerer, men uten konflikthåndtering.

---

## 4. B) Ytelsesanalyse – sannsynlige årsaker til treghet og lagg

Prioritert etter antatt effekt.

| Pri | Årsak | Sannsynlighet | Bevis (fil:linje) | Gjør annerledes i v2 |
|---|---|---|---|---|
| **1** | **Kamerabilder i full oppløsning brukes som miniatyrer.** Opplastede bilder konverteres til WebP **uten nedskalering**: 3072×4096 px (12 MP), 0,8 MB i snitt og opptil 1,6 MB, 29 MB for 36 bilder. De vises som 28–80 px-sirkler i hver oppgaverad, hvert plantekort og hver loggrad. Ett dekodet 12 MP-bilde tar omtrent 48 MB RAM, så flere titalls av dem på én skjerm gir minnepress, ny dekoding ved scrolling og hakking, særlig på mobil. | **Høy** | `app/api/plants/[id]/photo/route.ts:24` (`sharp(buffer).webp({quality:85})`). `<img>` uten størrelse eller srcset: `components/tasks/TaskCard.tsx:121`, `PlantGroupCard.tsx:190`, `SuggestionTaskRow.tsx:72`, `PotFertilizingGroup.tsx:169`, `app/logg/page.tsx:130`, `app/planter/page.tsx:569,653,737`, `app/page.tsx:972`, `app/planter/[id]/page.tsx:391,580` | Lag avledede versjoner ved opplasting (f.eks. 128, 512 og 1600 px) og bruk `srcset`/`sizes` eller `next/image`, med `loading="lazy"` og `decoding="async"`. Skaler ned i klienten (canvas) før opplasting. |
| **2** | **Kjører i dev-modus.** Port 3001 er `next dev`-scriptet. `.next/dev` er 521 MB og `next-development.log` viser over 10 døgn uptime med nettleserlogger som videresendes til serveren. Dev-modus betyr umodifisert React med dev-sjekker, StrictMode som kjører effekter to ganger, kompilering av hver rute ved første besøk (Turbopack), HMR-websocket og logg-videresending. | **Høy** | `package.json` (`"dev": "next dev -p 3001"`), `.next/dev/logs/next-development.log` (7 621 Browser LOG-linjer; gamle `[TRACE]`-logger viser samme plante logget opptil 242 ganger), prod-deploy bruker port 8031 (`deploy.yml`) | Kjør alltid `next build && next start` (gjerne med `output: 'standalone'`) under pm2 eller systemd lokalt også. Hold dev-serveren adskilt fra daglig bruk. |
| **3** | **Ingen optimistiske oppdateringer og nettverkskall etter hverandre.** Ved avkryssing kjøres `await PUT` på oppgaven og deretter `await POST` for neste oppgave, og UI-et oppdateres først etterpå. Med «vannet også» kommer 1–2 kall til. Hvert kall leser, parser og skriver **hele** `tasks.json` (88 KB, pen-formatert) atomisk gjennom en skrivekø. Masseregistrering, samle-knapper og ferie-av gjør N kall etter hverandre. | **Høy** | `lib/store/tasksStore.ts:113-175`, `:177-194`, `app/page.tsx:482-517` (løkker med `await snoozeTask`), `app/planter/page.tsx:162-205`, `app/planter/[id]/page.tsx:123-151`, `lib/data/db.ts:222-258`, `app/api/tasks/[id]/route.ts` | Oppdater UI-et optimistisk med tilbakerulling ved feil. Lag batch-endepunkter (`POST /tasks/complete` med liste). Regn ut neste oppgave på serveren i samme transaksjon. Bytt fra JSON-filer til **SQLite** (f.eks. better-sqlite3 eller Drizzle), som gir radvise oppdateringer i stedet for å skrive hele filen. |
| 4 | **Alt rendres på klienten og hele appen venter på oppstartsdata.** `ClientLayout` viser «Laster...» til alle tre fetchene (`/api/plants`, `/api/tasks` med **all** historikk, `/api/settings`) er ferdige ved hver full sidelasting. 41 filer har `'use client'`, og det brukes ingen serverkomponenter for data. | Middels | `components/layout/ClientLayout.tsx:15-36`, `app/layout.tsx:24` | Bruk serverkomponenter for lister og detaljer, med data hentet på serveren. Last bare åpne oppgaver og nylig historikk. Strøm innholdet eller vis skjelett per seksjon. |
| 5 | **Store komponenter som rendres på nytt med mye beregning.** `useTasksStore()` og `useSettingsStore()` brukes **uten selector**, så hele siden rendres på nytt ved enhver endring i storen. Ingen `React.memo` noe sted. Hjemskjermen regner ut alt i hver render uten `useMemo`: oppgavelister, 7 dager × filter over alle oppgaver, `resolveTask` med `plants.find`/`locations.find` (O(oppgaver × planter)), samle-forslag, grupper og flere sorteringer med `localeCompare(…, "nb")` (lager en ny Intl-collator per sammenligning). | Middels | `app/page.tsx:85-87`, `:372-640`, `app/planter/page.tsx:75-77`, `:224-270`, `app/planter/[id]/page.tsx:62-64`, `app/logg/page.tsx:46-48`. Filstørrelser: `app/page.tsx` 56 KB og `planter/[id]/page.tsx` 70 KB. | Bruk selectors med `useShallow`, normaliserte data (`Map` per id), `useMemo` for avledede lister, én felles `Intl.Collator('nb')` og `React.memo` på kort. Del opp sidene. |
| 6 | **Ingen virtualisering eller paginering.** Loggen viser alle fullførte oppgaver med bilde (vokser uten grense, nå 284), og plantelisten viser alle 87 planter med bilde. Søk skriver til sessionStorage og filtrerer på nytt for hvert tastetrykk. | Middels (øker over tid) | `app/logg/page.tsx:52-130`, `app/planter/page.tsx:131-134`, `:224-270` | Paginer eller bruk uendelig scrolling i loggen, og virtualiser lister over ca. 50 elementer. Bruk `useDeferredValue` på søk. |
| 7 | **Store bilder sendes til AI.** Diagnose og gjenkjenning sender base64 av hele kamerafila i JSON til `/api/gemini`, som er flere MB opp og deretter Gemini-ventetid. | Middels (gjelder bare disse flytene) | `lib/gemini/client.ts:40-57`, `app/diagnose/page.tsx:41-48`, `:253-290`, `app/planter/ny/page.tsx:194` | Skaler ned til ca. 1024–1536 px JPEG/WebP i klienten før sending, og vis fremdrift. |
| 8 | **AI-kall og timere på hjemskjermen.** Sesongtipset og dagsoversikten hentes ved første besøk hver dag eller sesong, og dagsoversikten oppdateres hvert 30. minutt med `setInterval`. Svarene caches i localStorage, men gir ekstra render og ventetid første gang. | Lav | `app/page.tsx:170-229`, `:248-370` | Generer på serveren (cron eller ved behov) og cache der, eller dropp funksjonen. |
| 9 | **App-ikon på 623 KB.** `icon.png` og duplikatet `leaf.png` er 623 KB PNG hver. | Lav | `src/app/icon.png`, `src/app/leaf.png` | Lag ikoner på 32, 180 og 512 px (få KB). |
| 10 | Wikipedia-oppslag fra klienten per anbefalt plante, uten cache | Lav | `components/plants/PlantThumbnail.tsx:9-17` | Hent via serveren og cache. |
| 11 | Layout-animasjon (`grid-template-rows`-transition) per kort, i tillegg til timere i `useExitingList` | Lav | `TaskCard.tsx:106-111`, `lib/hooks/useExitingList.ts` | Animer `transform`/`opacity`, eller bruk View Transitions. |
| 12 | Datavekst: fullførte oppgaver blir aldri ryddet eller arkivert, og hele historikken sendes til klienten | Lav nå, økende | `tasks.json` 425 rader, hvorav 284 fullførte | Skill historikk (logg) fra åpne oppgaver og hent historikken ved behov. |

**Ikke funnet:** Ingen store JSON-filer importeres inn i klientbundelen (seed-data i `lib/data/db.ts` brukes bare på serveren). Zustand bruker **ikke** `persist`. Serveren leser filer asynkront med `fs/promises`, ikke synkront. Klient-chunkene i prod-builden er moderate (1,9 MB totalt, største chunk 228 KB).

**Konklusjon:** Det meste av det brukeren opplever som «treg» og «lagger» forklares sannsynligvis av (1) dekoding av 12 MP-bilder i lister, (2) dev-modus og (3) avkryssinger som venter på flere serverkall som hvert skriver hele filer. Dette bør være utgangspunktet for arkitekturen i v2: SQLite, miniatyrer, optimistisk UI og prod-build.

---

## 5. C) Datamodell og datakilder

### 5.1 Entiteter (`src/lib/types/index.ts`)

```text
AppSettings (1)                 – by, snooze-dager, Gemini-modell(er), Netatmo-tokens, standardgjødsel
Location (rom)  1─n  Zone       – sonene ligger INNE I Location (embedded array)
Pot             → locationId, zoneId           – navn, liter, onVacation
Fertilizer                       – fullt gjødselregister (se T1)
Plant           → locationId, zoneId, potId?   – inneholder photoHistory[], lifecycleHistory[], geminiPlan
CareTask        → plantId, fertilizerUsed?(→Fertilizer.id)
```

| Entitet | Viktige felt | Merknader |
|---|---|---|
| **Plant** (`types:123-144`) | `id` (uuid), `name`, `commonName`, `latinName`, `type: 'staude' \| 'ettårig'`, `status: 'aktiv' \| 'dvale'`, `locationId`, `zoneId`, `potId?`, `inGround?`, `potDiameterCm/HeightCm?`, `photo?` (URL), `photoHistory[]`, `lifecycleHistory[]`, `geminiPlan?`, `createdAt`, `archivedAt?`, `notes?`, `onVacation?` | Bilder, journal og plan ligger inni planteobjektet. En plante er opptil ca. 4 KB JSON. 42 av 90 planter har plan, 37 har bilde. |
| **GeminiPlan** (`types:95-115`) | Intervall for vanning og gjødsling (dager), notater, `fertilizingRecommendedType` (**fritekst**), datoer for ompotting, hypping og beskjæring, `mistingIntervalDays`, `hardeningSchedule`, `annualPlan[{month, action}]`, `seasonalAdjustments[{months[], wateringIntervalDays, fertilizingIntervalDays}]`, `generalNotes` | Dette er «plantedatabasen», generert per plante. Svaret valideres ikke mot noe skjema (`parseGeminiJSON` plukker ut `{…}`, se `lib/gemini/types.ts:86`). |
| **PlantLifecycleEvent** (`types:16-21`) | `type` (fri streng med forhåndsdefinerte etiketter), `date`, `datePrecision: 'day' \| 'month'`, `notes?` | Journal. Månedspresisjon er nyttig for «kjøpt våren 2025». |
| **CareTask** (`types:146-155`) | `id`, `plantId`, `type` (7 typer), `dueDate`, `completedAt?`, `snoozedUntil?`, `note?`, `fertilizerUsed?` | **Samme tabell for planlagte oppgaver og logg.** En fullført oppgave er en logglinje. Neste forekomst opprettes som en ny rad ved fullføring. |
| **Location / Zone** (`types:30-53`) | Location: `isOutdoor`, `netatmoModuleId`, `tempSummerAvg/WinterAvg`. Zone: `lightCondition` (full sol/halvskygge/skygge), `isRainExposed`, `hasGrowLight`, `hasHeatMat`, `windowDirection`, `distanceToWindowM`, `luxSummer/Winter` | 4 lokasjoner med til sammen 11 soner i dag |
| **Pot** (`types:55-62`) | `name`, `sizeLiters`, `locationId`, `zoneId`, `onVacation` | 8 potter. Plantene arver plassering fra potta. |
| **Fertilizer** (`types:64-81`) | Se T1 | 8 stk |

### 5.2 Lagring

| Lag | Hva | Hvor |
|---|---|---|
| **Server – JSON-filer** | `plants.json`, `tasks.json`, `settings.json` (lokasjoner, potter, gjødsel og innstillinger samlet) | `lib/data/db.ts:5-6`, `:222-258` (atomisk skriving med temp-fil og rename, kø per fil innad i én prosess). I prod lenkes `data/` inn utenfor app-mappen (`deploy.yml`). |
| **Server – bilder** | `data/images/<plantId>-<timestamp>.webp`, serveres via `/api/images/[filename]` | `api/plants/[id]/photo/route.ts`, `api/images/[filename]/route.ts` |
| **Klient – zustand** | `plantsStore`, `tasksStore`, `settingsStore` og `diagnoseStore` (diagnose-tilstand mellom navigasjoner). **Ingen persist.** | `lib/store/*.ts`. Fylles én gang i `ClientLayout.tsx:15-27`. |
| **Klient – localStorage** | UI-valg (sortering, visning), cache for vær per dag, sesongtips, AI-dagsoversikt, «samle»-handlinger utført i dag og Netatmo-temperaturer | `app/page.tsx:108-150`, `DailySummaryCard.tsx:40-55`, `netatmo/page.tsx:41`, `:132` |
| **Klient – sessionStorage** | Filter, søk og sortering i plantelisten, valgt gjødsel i vannkanna | `app/planter/page.tsx:104-134`, `app/page.tsx:114-116` |

Migrering finnes bare som et ad hoc-steg: `growthStage` gjøres om til `status` ved lesing (`lib/data/db.ts:276-285`).

### 5.3 Hvor plantedataene kommer fra

| Kilde | Brukes til | Hvor |
|---|---|---|
| **Google Gemini** (via egen proxy) | Pleieplan, hurtiginfo ut fra navn, gjenkjenning fra bilde, diagnose og chat, planteanbefalinger per sone, plasseringsråd, gjødselråd per potte, dagsoversikt og sesongtips | `app/api/gemini/route.ts`, `lib/gemini/prompts.ts` (735 linjer med norske prompter som ber om kilder som RHS og The Spruce, `:39`) |
| **met.no / Open-Meteo** | 7-dagers værvarsel og geokoding | `app/api/weather/route.ts` |
| **Netatmo API** | Temperaturhistorikk per rom (kalles fra nettleseren) | `lib/netatmo/client.ts` |
| **Wikipedia REST** | Miniatyrbilder for anbefalte planter | `components/plants/PlantThumbnail.tsx` |
| **Seed-data i koden** | Lokasjoner, potter og gjødsel for brukerens egen balkong og leilighet | `lib/data/db.ts:15-215` |

Appen har **ingen egen plantedatabase og ingen scraping**. All plantekunnskap kommer fra LLM-en per plante og lagres i `plant.geminiPlan`.

### 5.4 Svakheter i datamodellen å ta med til v2

- Planlagte oppgaver og logg ligger i samme liste. Det har gitt duplikat-bugs, og koden har lange forklarende kommentarer om det (`tasksStore.ts:127-139`). I v2 bør pleieplanen (regel og intervall) skilles fra hendelser (logg), og neste forfall bør regnes ut fra siste hendelse i stedet for å lagres som egne rader.
- `fertilizingRecommendedType` er fritekst som matches mot gjødselnavn. Bruk en strukturert referanse i stedet.
- Bilder ligger inne i Plant (`photo` og `photoHistory`). En egen `Photo`-tabell med varianter (miniatyr og full størrelse) og kobling til hendelse/journal er bedre.
- Ingen validering av skjema (f.eks. zod) verken for API-input eller AI-svar.
- Sikkerhet: API-et er åpent uten autentisering, Gemini-proxyen kan misbrukes av alle som når serveren, og `GET /api/settings` sender Netatmo access- og refresh-token til nettleseren.
- Duplisering deler bildefil, så sletting av én plante sletter bildet til kopien (`api/plants/[id]/route.ts:33-37`). Sletting av en plante fjerner heller ikke `photoHistory`-filene.

---

## 6. Anbefalinger til v2 (kort)

1. **Datalag:** SQLite med migreringer og egne tabeller for plant, location, zone, pot, fertilizer, care_schedule, care_event, lifecycle_event og photo. Hold logikken (neste forfall) på serveren.
2. **Bilder:** Lag miniatyrer og varianter ved opplasting, skaler ned i klienten først og bruk `srcset`.
3. **Kjøring:** Prod-build overalt (pm2 eller systemd). Dev-server bare under utvikling.
4. **UI:** Serverkomponenter for lesing, optimistiske mutasjoner (f.eks. TanStack Query eller server actions), normaliserte store-selectors og mindre komponenter. Virtualiser lange lister.
5. **Behold differensiatorene:** gjødselregister, vannkanne-modus, potter med flere planter, ferie/vanningssystem, samle-oppgaver, diagnose med chat og plantekontekst, «Hvor kan den stå?», utendørs- og grønnsaksstøtte, plantejournal med månedspresisjon.
6. **Nytt som mangler:** push-varsler (PWA), innebygd lysmåler, og et strukturert plantegrunnlag (database og API) som AI-planen kan ta utgangspunkt i.
