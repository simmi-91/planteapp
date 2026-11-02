# Arbeidsplan for resten av v2

Koordinator: hovedsesjonen. Den deler ut oppgaver, går gjennom og tester leveranser, fører dem inn på `v2`, krysser av her, skriver i `docs/ARBEIDSLOGG.md` og committer per ferdig oppgave (brukeren pusher selv).
Bakgrunn: `docs/OPPSUMMERING.md`, `docs/design-hendelser-og-logg.md` og `docs/planteapp-v1-funksjoner.md` (bare ✅-punkter).

**Status:** ⬜ ikke startet · 🔄 pågår · 🔍 levert, til gjennomgang · ✅ ferdig · ⏸ venter på avklaring

## Oversikt

| # | Oppgave | Runde | Avhenger av | Arbeider | Status |
|---|---|---|---|---|---|
| 1 | Planter: liste med søk og filter, og plantedetalj (info, plan, logg, bilder) | 1 | – | worker-1 | ✅ |
| 2 | Innstillinger: steder, soner, potter og gjødsel (vis, legg til, endre, slett) | 1 | – | worker-2 | ✅ |
| 3 | PWA og push: installerbar app, daglig samlevarsel med «Vannet ✓» og «Utsett» | 1 | – | worker-3 | ✅ (VAPID-nøkler i prod gjenstår, brukeren) |
| 4 | Ny plante og rediger plante, med bildeopplasting (miniatyrer) | 2 | 1, 2 | worker-2 | ✅ |
| 5 | «+ Hendelse»: milepæler med maler, flytting med før/etter, midlertidige justeringer | 2 | 1 | worker-1 | ✅ |
| 6 | Arkiv og dvale: arkiver/gjenopprett, dvale med vekk-opp-dato | 2 | 1 | worker-1 | ✅ |
| 7 | Smart plan: «Var jorden tørr?»-læring og forklaring av intervallet | 2 | 1 | worker-3 | ✅ |
| 8 | Vannkanne-modus, «vannet også» ved gjødsling, gjødsling samlet per potte | 3 | 2 | worker-4 | ✅ |
| 9 | Samle oppgaver («Samle gjødsling til fredag») og ferie per plante/potte | 3 | – | worker-5 | ✅ |
| 10 | Masseregistrering og sveip på oppgaverader | 3 | – | worker-4 | ✅ |
| 11 | Vær fra met.no på I dag, frost- og regnvarsel for uteplanter | 3 | 2 | worker-6 | ✅ |
| 12 | AI-pleieplan via Gemini (forslag som må godkjennes; dusjing bare når arten trenger det) | 4 | 7 | worker-7 | ✅ |
| 13 | Diagnose med chat som kjenner plantens logg | 4 | 1 | worker-8 | ✅ |
| 14 | Gjenkjenning av plante og frøpose | 4 | 4 | worker-9 | ✅ |
| 15 | Lysmåler med kamera, og «Hvor kan den stå?» | 4 | 2 | worker-9 | ✅ |
| 16 | Netatmo-tilkobling: OAuth, lim inn token, kryptering, fornyelse, moduler, kobling sted ↔ modul | 5 | – | worker-10 (Opus) | ✅ |
| 17 | Netatmo-innstillinger: tydelig steg-for-steg, koble til, status, velg modul per sted | 5 | API-avtalen | worker-11 (Sonnet) | ✅ |
| 18 | Daglige klimadata: henting hver natt, 12 måneders historikk, sesongsnitt på stedet | 5 | API-avtalen | worker-12 (Sonnet) | ✅ |
| 19a | Målt luftfuktighet styrer dusjing, og målte tall til AI-plan, plassering og diagnose | 6 | 16, 18 | worker-13 (Sonnet) | ✅ |
| 19b | Klimakort per sted og på plantesiden, og frostvarsel målt på balkongen | 6 | 16, 18 | worker-14 (Sonnet) | ✅ |
| 20 | Hetebølge: varsel og kortere vanningsintervall når et sted er klart varmere enn normalt | 6 | 18 | koordinator | ✅ |
| 21 | Melding på I dag når Netatmo-målingene er mer enn 2 døgn gamle | 6 | 16 | koordinator | ✅ |
| 22 | Vekk-opp-dato med forslag (årsplan → AI → regel), også for planter som allerede er i dvale | 7 | – | worker-15 (Sonnet) | ✅ |
| 23 | Forslag om dvale, arkivering og vekking for planter ute etter målt klima | 7 | API-avtalen | worker-16 (Sonnet) | ✅ |

## Oppgavene i detalj

### 1. Planter (liste og detalj)
- `/planter`: kort per plante med bilde, navn, rom/sone og «sist stelt»-ikoner. Søk på navn og latinsk navn. Filter: rom, aktiv/dvale/arkivert.
- `/planter/:id`: stort bilde, info (art, potte, sone), pleieplan per oppgavetype med neste frist, logg (stell, hoppet over og milepæler, nyeste først), bildegalleri (512 og 1600).
- API: `GET /plants`, `GET /plants/:id` (med plan og logg). Nye filer: `routes/plants.ts`, `pages/Plants.tsx`, `pages/PlantDetail.tsx`.

### 2. Innstillinger: steder, soner, potter, gjødsel
- Egne undersider under `/innstillinger`. Sone har lys, vindusretning, avstand, luftfuktighet (brukes av dusjing-regelen), regnutsatt, vekstlys, varmematte.
- Gjødsel har alle feltene fra skjemaet, og «aktiv». Standardgjødsel velges her.
- Sletting: blokker hvis noe bruker raden, eller be om bekreftelse og flytt planter til «uten sone».
- API: `routes/locations.ts`, `routes/pots.ts`, utvid `routes/fertilizers.ts`.

### 3. PWA og push
- Manifest, ikoner og service worker (installerbar på Android). Ingen offline-krav utover at appen åpner.
- Web Push med VAPID (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` i env, dokumentert i `.env.example` og README).
- Tikker i serveren: én samlet push per bruker per dag på `notifyTime` («3 planter trenger vann»), handlingsknapper «Vannet ✓» (fullfører dagens vanning) og «Utsett». Lagre at dagens varsel er sendt.
- Innstillinger: slå varsler på/av og velg tidspunkt. Rydd bort utløpte abonnementer (410).

### 5. «+ Hendelse» (milepæler)
- Knapp på plantesiden. Maler: Ompottet, Flyttet, Tatt inn, Plantet ut, Kraftig beskåret, Sådd, Kjøpt, Høstet, Diagnostisert, Friskmeldt, Delt, Stikling tatt, Egen. Malen forhåndsvelger handlinger og spør bare om det som endres (sone, potte, jord). Dato med dag- eller månedspresisjon, notat.
- Endringer lagres med før/etter i `events.changes` og oppdaterer planten. Flytting i redigering skal senere bruke samme vei.
- Midlertidige justeringer (`temp_adjustments`) etter tabellen i design-dokumentet, med begrunnelse og sluttdato, vist på plantesiden.
- Kan redigeres og slettes fra loggen.

### 6. Arkiv og dvale
- Arkiver (med notat, f.eks. «ferdig for sesongen») og gjenopprett fra plantesiden. Arkiverte vises i listen under Arkiverte.
- Dvale: sett i dvale med vekk-opp-dato (forslag fra v1-planens årsplan hvis den finnes), vekk opp. Logges som milepæler.

### 4. Ny plante og rediger plante
- `/planter/ny` og `/planter/:id/rediger`: navn, vanlig/latinsk navn, staude/ettårig, sone, potte (delt potte eller egen: diameter, materiale, drenering), i bakken, jord, notater. Pleieplan: intervall per type (vanning, gjødsling, dusjing), av/på.
- Bildeopplasting: ta bilde eller velg fil, lag 128/512/1600 med sharp (felles med importen), sett som forsidebilde.
- Endring av sone eller potte i redigering lagres som milepæl («Flyttet» / «Ompottet») med før/etter.
- Server i egen fil (`routes/plantEdit.ts`) så den ikke kolliderer med #5.

### 7. Smart plan: læring og forklaring
- «Var jorden tørr?»: spørres bare når vanning fullføres minst 2 dager før fristen (ja → læring ×0,9). Utsett av vanning spør «Er jorden fortsatt fuktig?» (ja → ×1,08). Læringsfaktoren holdes mellom 0,6 og 1,6, lagres i `schedules.learnedFactor`, og svaret i `events.soilWasDry`. Vanlig kort trykk på fristen spør ikke.
- Forklaring av intervallet på plantesiden: «Hver 9. dag: vinter (hver 14.), læring −10 %, midlertidig: ompottet». Nullstill læring.
- Grunnintervall per art (faktortabellene i 4.4) tas med AI-planen i #12, så faktorene ikke telles dobbelt med intervallene fra v1.
- Runde 2: worker-3 eier `schema.ts` hvis noe trengs.

### 8. Vannkanne, «vannet også», gjødsling per potte
- **Vannkanne-modus** på I dag: velg gjødselen som er i kanna. Mens den er på, gir avkrysning av vanning også gjødsling med den gjødselen for planter som har gjødsling forfalt eller innen 3 dager. Radene som får gjødsel er merket. Valget huskes på enheten resten av dagen.
- **«Vannet også»**: fullføres gjødsling med flytende gjødsel, fullføres også vanningen hvis den forfaller innen 2 dager. Avkrysning i langt-trykk-arket, på som standard for flytende gjødsel.
- **Gjødsling per potte**: planter i samme delte potte får én gjødslingsrad på I dag («Plantekasse · 3 planter») som fullfører alle.

### 9. Samle oppgaver og ferie
- **Samle**: når minst 3 oppgaver av samme type (gjødsling eller dusjing, ikke vanning) forfaller innen de neste 4 dagene, foreslår I dag/Kommende «Samle gjødsling til fredag (5)». Det flytter de tidligere frem til én dag med utsett (maks 3 dagers forsinkelse). Kan angres.
- **Ferie**: ferie per plante og potte (feltene finnes) settes fra plantesiden og pottesiden, og vises på I dag som «På ferie: 3 planter». Ferie for hele hjemmet med fra/til-dato (skjemaendring, worker-5 eier skjemaet i runde 3): i perioden vises ingen vanning, og etter hjemkomst samles det som har forfalt.

### 11. Vær
- met.no Locationforecast (compact) for brukerens posisjon (`latitude`/`longitude` i innstillinger; «Bruk min posisjon» med nettleserens posisjon, eller søk på sted). Bufres på serveren (1 time, `User-Agent` som met.no krever).
- Kort på I dag: i dag og 3 dager frem (min/maks, nedbør, symbol).
- **Frost**: under 2 °C de neste 48 timene → varsel med uteplantene det gjelder. **Regn**: minst 5 mm siste/neste 24 timer → forslag om å hoppe over vanning for regnutsatte uteplanter (én knapp, kan angres). Frostvarsel tas også med i det daglige push-varselet.

### 10. Masseregistrering og sveip
- **Sveip** på oppgavelinjer: mot tommelsiden = fullfør, bort fra den = utsett (følger venstre/høyrehånd). Terskel og tilbakefjæring, ingen konflikt med vertikal scroll. Avkrysningsknappene blir værende.
- **Masseregistrering**: «Velg flere» på I dag og i plantelista. Velg planter, så ett stell (vanning, gjødsling med gjødselvalg, dusjing, egen) og dato. Lagres som stell for hver plante som har planen. Planter uten plan får hendelsen uten å endre planen. Én toast med Angre.

### Runde 5: Netatmo (se også `docs/netatmo-plan.md`)
Koordinatoren har lagt inn grunnlaget på `main`: tabellene `netatmo_accounts` og `climate_daily`, kolonnene `locations.netatmoModuleId/netatmoDeviceId` (migrering `0008_netatmo`), env `NETATMO_CLIENT_ID`, `NETATMO_CLIENT_SECRET`, `NETATMO_ENC_KEY`, og `src/server/lib/netatmo.ts` med fast grensesnitt (`netatmoGet`, `netatmoModules`, `netatmoConfig`, `netatmoRedirectUri`, `NetatmoError`, typen `NetatmoModule`). Ingen arbeider endrer skjemaet; trengs det, spør koordinatoren.

**API-avtale (alle bak innlogging):**
- `GET /api/netatmo/status` → `{ configured: { clientId, clientSecret, encKey }: boolean, redirectUri: string, connected: boolean, connectedAt: string|null, lastSyncAt: string|null, lastError: string|null }`
- `GET /api/netatmo/connect` → 302 til Netatmo (åpnes som vanlig lenke i nettleseren)
- `GET /api/netatmo/callback` → 302 til `/innstillinger/netatmo?tilkobling=ok` eller `?tilkobling=feil&melding=<tekst>`
- `POST /api/netatmo/token` `{ refreshToken }` → `{ connected: true }` eller 400 `{ error }` (alternativ: token fra Netatmos token-generator)
- `DELETE /api/netatmo` → kobler fra (sletter tokenene, beholder klimadata)
- `GET /api/netatmo/modules` → `{ modules: NetatmoModule[] }` (409 når ikke tilkoblet)
- `PATCH /api/locations/:id` tar også `netatmoModuleId` og `netatmoDeviceId` (begge `string|null`), og `GET /api/locations` returnerer dem
- `POST /api/netatmo/sync` → `{ locations: number, days: number }` (henter nå, fra #18)
- `GET /api/locations/:id/climate?days=30` → `{ days: [{ date, tempMin, tempMax, tempAvg, humidityMin, humidityMax, humidityAvg }] }` (fra #18)

### 16. Netatmo-tilkobling (server)
- Fyll inn `lib/netatmo.ts`: AES-256-GCM-kryptering av tokenene med `NETATMO_ENC_KEY`, fornyelse når tokenet utløper innen 5 minutter, ny refresh-token lagres med en gang, bare én fornyelse om gangen per bruker. Ved `invalid_grant` settes `lastError` og det kreves ny tilkobling.
- OAuth (authorization code, scope `read_station`, `state` i kortlivet cookie), callback, «lim inn token», koble fra, status, moduler (getstationsdata), og `netatmoModuleId/netatmoDeviceId` på steder.
- Rutene i `src/server/routes/netatmo.ts`. Tester med lagrede Netatmo-svar (ingen ekte kall i testene).

### 17. Netatmo-innstillinger (klient)
- Ny side `/innstillinger/netatmo` med lenke fra Innstillinger. Steg for steg, tydelig: 1) dev.netatmo.com → appen din, 2) Redirect URI (vis den ekte adressen fra status, med kopier-knapp), 3) Client ID, Client secret og en krypteringsnøkkel i `.env` på serveren (vis hvilke som mangler, aldri verdier), 4) «Koble til Netatmo». Alternativ: lim inn refresh-token fra token-generatoren (scope `read_station`).
- Etter tilkobling: modulene med siste temperatur, fuktighet, batteri; velg modul per sted (foreslå etter navn); «Hent data nå»; «Koble fra».

### 18. Daglige klimadata (server)
- `src/server/lib/climate.ts` + `routes/climate.ts`: for hvert sted med modul, hent `getmeasure` (scale `1day`, `min_temp,max_temp,temperature,min_hum,max_hum,humidity`) via `netatmoGet`, og skriv `climate_daily` (upsert per sted og dato). Første gang 12 måneder bakover, deretter siste 3 dager hver natt (kl. 03:30 i brukerens tidssone, i samme tikker-mønster som push). Etter henting: oppdater `tempSummerAvg`/`tempWinterAvg` på stedet (mai–september / oktober–april).
- Funksjonene tar API-funksjonen som parameter, så de kan testes med lagrede svar.


### Runde 6: målte data i appen
Ekte data (2026-11-02): ett år for alle fire stedene, snitt alltid mellom min og maks. Inne 33–43 % fuktighet og 22–25 °C nå; sommermaks inne 30–34 °C; balkongen −13 til 36 °C.

### 19a. Målt luftfuktighet og AI (server)
- `climateSummary` / `measuredHumidity` i `lib/climateSummary.ts`.
- **Dusjing**: ute → aldri; sone «høy»/«lav» satt for hånd gjelder; ellers målt snitt siste 14 dager (minst 7 dager): under `DRY_HUMIDITY = 45` % → dusjing; uten målinger: kalenderen (oktober–april). Forklart i «Hvorfor disse intervallene?».
- **AI**: aiPlan, placement og diagnose får målt temperatur og fuktighet siste 30 dager.

### 19b. Klima i appen
- Klimakort (30 dager) per sted og på plantesiden. Frost målt på balkongen (`minTempToday`) i værkortet og morgenvarselet.

### 20. Hetebølge
- Snitt av 3 siste hele dager mot medianen av 60 dager før (stedets eget normalnivå). +3 °C → vanningsintervall ×0,8, +5 °C → ×0,65. Ikke under 25 °C inne / 20 °C ute. Varsel på I dag, i morgenvarselet og i forklaringen.

### 21. Gamle Netatmo-målinger
- Melding på I dag når tilkoblet og siste henting er eldre enn 2 døgn.

### Runde 7: dvale (`#22`, `#23`)
Brukeren vet ikke hva en vekk-opp-dato bør være, så datoen er alltid et **forslag med begrunnelse** som bekreftes. Ingenting settes automatisk. Testcaser: Påskelilje (løk i potte ute, importert i dvale uten dato) og Klatrevillvin (staude ute).

**API-avtale:**
- `GET /api/plants/:id/wake-suggestion` → `{ date: 'YYYY-MM-DD', reason: string, signs: string | null, source: 'årsplan' | 'ai' | 'regel' }` (#22)
- `PATCH /api/plants/:id/wake-date` `{ wakeUpOn: string | null }` → `{ ok: true }`, bare for planter i dvale; oppdaterer vekk-opp-planen (#22)
- `GET /api/tasks` får `dormancySuggestions: [{ plantId, plantName, locationId, locationName, kind: 'dvale' | 'arkiver' | 'vekk', reason }]` (#23)
- `POST /api/dormancy-suggestions/dismiss` `{ plantId, kind, days? }` → `{ until }` («Ikke ennå», standard 7 dager) (#23)

### 22. Vekk-opp-dato med forslag
- Forslag: (1) v1-årsplanen, (2) Gemini (art, levetid, notater, ute/inne, sted, by, dato, målt klima) → dato, begrunnelse og tegn å se etter, (3) regel (ute 1. april, løk ute 1. mars, inne 1. mars). Fram i tid, høyst 14 måneder. Bufres per plante i et døgn.
- «Endre vekk-opp-dato» for planter i dvale; forslaget med begrunnelse også i «Sett i dvale».

### 23. Forslag om dvale og vekking ute
- `lib/dormancyCore.ts`: høst (september–desember) snitt 7 siste hele dager under `AUTUMN_TEMP = 5` °C eller målt frost → staude ute: dvale, ettårig ute: arkiver. Vår (februar–juni): planter i dvale ute og snitt over `SPRING_TEMP = 8` °C → vekk. Bare steder med målinger.
- Ett samlekort på I dag med knapper og «Ikke ennå» (lagret i `planteapp_suggestion_dismissals`), linje i morgenvarselet.

### Felles for runde 4
- All AI går gjennom `src/server/lib/gemini.ts` (`geminiJson` med zod-skjema, `geminiText`, `imagePart`). Modell fra `GEMINI_MODEL` (standard `gemini-3.1-flash-lite`). Grense: 60 kall per bruker per time. v1-promptene kan gjenbrukes: `git show 32d50fe:src/lib/gemini/prompts.ts`.
- Runde 4: worker-8 eier `schema.ts` hvis noe trengs.

### 12. AI-pleieplan
- «Lag AI-plan» på plantesiden, og «Lag ny plan for nye forhold?» etter milepæler som endrer plassering (Flyttet, Tatt inn, Plantet ut, Ompottet). Også «Foreslå plan» i skjemaet for ny plante.
- Gemini får art, plassering (lys, vindu, avstand, luftfuktighet, ute/inne, regn), potte, jord, sesong, kort loggsammendrag, nåværende plan og brukerens gjødselregister. Svar: intervaller for vanning og gjødsling, dusjing **bare** hvis arten trenger fuktig luft der den står, sesongintervaller, anbefalt gjødsel fra registeret, ompottingsdato, notater og årsplan.
- Vises som forskjell mot nåværende plan. Tas bare i bruk når brukeren godkjenner (aldri i stillhet). Lagres i `plants.aiPlan` og schedules. Læringsfaktoren nullstilles for typer der intervallet endres.

### 13. Diagnose med chat
- «Diagnose» på plantesiden: ett eller flere bilder + beskrivelse. Gemini får bildene, planten, plasseringen og de siste ukenes logg. Svar: frisk/syk, diagnose, årsak, behandling (liste), forebygging, alvorlighet.
- Oppfølgingsspørsmål i chat som husker samtalen og plantens logg.
- «Lagre i loggen» lagrer milepælen Diagnostisert (samme format som v1-diagnosene, som allerede vises pent) med bildene koblet til hendelsen.

### 14. Gjenkjenning av plante og frøpose
- I skjemaet for ny plante: «Gjenkjenn fra bilde» gir navn, latinsk navn, staude/ettårig og alternativer å velge mellom. «Les frøpose» leser teksten på posen og fyller navn, sort, latinsk navn og så-/plantetips i notater.
- Bildet som ble brukt kan bli plantens første bilde.

### 15. Lysmåler og «Hvor kan den stå?»
- **Lysmåler** i sonens skjema: kameraet (bakkamera, getUserMedia) måler gjennomsnittlig lysstyrke i et sentralt felt og gir en av fire kategorier (mørkt, skygge, indirekte, sol) med et grovt lux-anslag. Ikke presise lux-tall. Forklar at man skal holde telefonen der planten står, med kameraet mot vinduet. «Bruk» setter sonens lys og lux (sommer/vinter etter måned).
- **«Hvor kan den stå?»** på plantesiden: Gemini rangerer brukerens soner (lys, luftfuktighet, ute/inne, temperatur, regn) for planten: god / ok / dårlig med begrunnelse. «Flytt hit» lager milepælen Flyttet (#5).

## Regler for arbeiderne
- Les `CLAUDE.md`. **Ikke commit, ikke push.** Endringene blir liggende i worktreen. Koordinatoren fører dem inn.
- Jobb bare i din egen worktree. Rør ikke andres filer. Felles filer (`src/server/index.ts`, `src/client/main.tsx`, `src/client/Layout.tsx`, `src/client/lib/api.ts`) får bare små tillegg for å koble inn ditt.
- **Skjema:** Bare én arbeider per runde kan endre `schema.ts`. I runde 1 og 2 var det worker-3, i runde 3 er det worker-5. Kjør `pnpm db:generate` i din worktree og si fra i rapporten. Koordinatoren nummererer migreringen på nytt hvis det trengs.
- **Oppsett i worktree:** `pnpm install`, kopier `.env` fra hovedmappen og sett egne porter (worker-1: `PORT=8041`, web 5174; worker-2: 8042/5175; worker-3: 8043/5176; worker-4: 8044/5177; worker-5: 8045/5178; worker-6: 8046/5179; worker-7: 8047/5180; worker-8: 8048/5181; worker-9: 8049/5182; worker-10: 8050/5183; worker-11: 8051/5184; worker-12: 8052/5185; worker-13: 8053/5186; worker-14: 8054/5187; worker-15: 8055/5188; worker-16: 8056/5189) og `IMAGE_DIR=/home/elin/_server_/planteapp2/img`. Start egen dev-server (`pnpm dev:api` og `pnpm exec vite --port <web>`), og stopp den når du er ferdig. Den lokale MySQL-databasen deles.
- **Innlogging i tester:** lag en session i `planteapp_sessions` (`id = sha256(token)` hex, bruker `elin91sim@gmail.com`), send cookien `planteapp_session=<token>`, og slett den etterpå. Data du endrer under testing skal settes tilbake (sjekk antall rader før og etter).
- Skriv kode som ligner den som finnes. All tekst i appen er norsk bokmål. Venstre-/høyrehånd: knapper på tommelsiden, tekst alltid venstrestilt (`HandedRow`).
- Ferdig betyr: `pnpm typecheck` og `pnpm build` er grønne, og funksjonen er testet mot API-et (og i nettleser hvis mulig, Playwright finnes i `~/.npm/_npx/e41f203b7505f1fb/node_modules/playwright`).
- Rapport (kort, norsk): filer, API-endringer, skjemaendringer, hva som er testet, og hva som gjenstår.

## Logg
- 2026-10-29: Planen laget. Runde 1 startet (oppgave 1, 2 og 3).
- 2026-10-29: #12 ferdig. **Alle 15 oppgavene er ferdige.**
- 2026-10-29: #15 ferdig. Bare #12 gjenstår (worker-7).
- 2026-10-29: #13 ferdig. worker-8 er ledig.
- 2026-10-29: #14 ferdig. worker-9 får #15.
- 2026-10-29: Runde 4 startet med tre Opus-arbeidere: worker-7 (#12), worker-8 (#13), worker-9 (#14). Felles Gemini-klient lagt til av koordinator.
- 2026-10-29: #10 ferdig. Runde 3 er ferdig.
- 2026-10-29: #11 ferdig. worker-5 og worker-6 er ledige; runde 4 (AI) venter på brukeren.
- 2026-10-29: #9 ferdig.
- 2026-10-29: #8 ferdig. worker-4 får #10.
- 2026-10-29: Runde 3 startet 13:45 med tre Sonnet-arbeidere: worker-4 (#8), worker-5 (#9), worker-6 (#11). Ved ~90 % bruk: pause på trygt punkt. Planlagt fortsettelse 18:35.
- 2026-10-29: #6 ferdig. Runde 2 er ferdig.
- 2026-10-29: #7 ferdig. worker-3 venter på ny oppgave.
- 2026-10-29: #4 ferdig. worker-2 venter på ny oppgave (modellvalg avklares med brukeren).
- 2026-10-29: #5 ferdig (med skarpere hovedbilde). worker-1 får #6.
- 2026-10-29: #3 ferdig. worker-3 får #7. Runde 1 er ferdig.
- 2026-10-29: #2 ferdig. worker-2 får #4.
- 2026-10-29: #1 ferdig. worker-1 får #5 og deretter #6 (begge bygger på plantesiden, så de holdes hos samme arbeider).
- 2026-11-02: Runde 5 (Netatmo) startet. Koordinator la inn tabeller, env og grensesnitt i `lib/netatmo.ts`. worker-10 (Opus) #16, worker-11 (Sonnet) #17, worker-12 (Sonnet) #18.
- 2026-11-02: #17 ferdig (mot mockede svar; ekte test når #16 og #18 er inne).
- 2026-11-02: #18 ferdig (mot lagrede svar; antakelsene om dagstidsstempel og døgnsnitt verifiseres med ekte data). Bare #16 gjenstår i runde 5.
- 2026-11-02: #16 ferdig. Runde 5 er ferdig; ekte tilkobling testes i prod. Runde 6 (#19) venter på ekte data.
- 2026-11-02: Data sjekket (ett år, snitt mellom min og maks). Runde 6 startet: worker-13 (Sonnet) #19a, worker-14 (Sonnet) #19b. Grense for tørr luft satt til 45 % fordi inneluften er 33–43 %.
- 2026-11-02: Døgnskillet bekreftet mot Netatmo-appen (Soverom 1. nov: 21,3 / 22,2 °C). Begge antakelsene i #18 stemmer.
- 2026-11-02: #19b ferdig.
- 2026-11-02: #19a ferdig. Runde 6 er ferdig. #20 (temperaturfaktor) venter på brukeren.
- 2026-11-02: #20 hetebølge og #21 melding om gamle målinger ferdig (koordinator).
- 2026-11-02 13:13: Runde 7 (dvale) startet: worker-15 (Sonnet) #22, worker-16 (Sonnet) #23. Ukommitterte endringer (håndvalg bare på I dag, «Vann nå») gitt arbeiderne som grunnlags-patch.
- 2026-11-02: #22 og #23 ferdig og testet sammen. Koordinator rettet kildenavn i #22 til avtalen (`årsplan`/`ai`/`regel`) og reparerte planen (avsnittene for runde 4, 6 og 7 hadde falt ut).
