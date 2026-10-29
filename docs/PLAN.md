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
| 8 | Vannkanne-modus, «vannet også» ved gjødsling, gjødsling samlet per potte | 3 | 2 | – | ⬜ |
| 9 | Samle oppgaver («Samle gjødsling til fredag») og ferie per plante/potte | 3 | – | – | ⬜ |
| 10 | Masseregistrering og sveip på oppgaverader | 3 | – | – | ⬜ |
| 11 | Vær fra met.no på I dag, frost- og regnvarsel for uteplanter | 3 | 2 | – | ⬜ |
| 12 | AI-pleieplan via Gemini (forslag som må godkjennes; dusjing bare når arten trenger det) | 4 | 7 | – | ⬜ |
| 13 | Diagnose med chat som kjenner plantens logg | 4 | 1 | – | ⬜ |
| 14 | Gjenkjenning av plante og frøpose | 4 | 4 | – | ⬜ |
| 15 | Lysmåler med kamera, og «Hvor kan den stå?» | 4 | 2 | – | ⬜ |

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

### 8–15
Detaljeres når runden starter.

## Regler for arbeiderne
- Les `CLAUDE.md`. **Ikke commit, ikke push.** Endringene blir liggende i worktreen. Koordinatoren fører dem inn.
- Jobb bare i din egen worktree. Rør ikke andres filer. Felles filer (`src/server/index.ts`, `src/client/main.tsx`, `src/client/Layout.tsx`, `src/client/lib/api.ts`) får bare små tillegg for å koble inn ditt.
- **Skjema:** Bare én arbeider per runde kan endre `schema.ts`. I runde 1 og 2 er det worker-3. Kjør `pnpm db:generate` i din worktree og si fra i rapporten. Koordinatoren nummererer migreringen på nytt hvis det trengs.
- **Oppsett i worktree:** `pnpm install`, kopier `.env` fra hovedmappen og sett egne porter (worker-1: `PORT=8041`, web 5174; worker-2: 8042/5175; worker-3: 8043/5176) og `IMAGE_DIR=/home/elin/_server_/planteapp2/img`. Start egen dev-server (`pnpm dev:api` og `pnpm exec vite --port <web>`), og stopp den når du er ferdig. Den lokale MySQL-databasen deles.
- **Innlogging i tester:** lag en session i `planteapp_sessions` (`id = sha256(token)` hex, bruker `elin91sim@gmail.com`), send cookien `planteapp_session=<token>`, og slett den etterpå. Data du endrer under testing skal settes tilbake (sjekk antall rader før og etter).
- Skriv kode som ligner den som finnes. All tekst i appen er norsk bokmål. Venstre-/høyrehånd: knapper på tommelsiden, tekst alltid venstrestilt (`HandedRow`).
- Ferdig betyr: `pnpm typecheck` og `pnpm build` er grønne, og funksjonen er testet mot API-et (og i nettleser hvis mulig, Playwright finnes i `~/.npm/_npx/e41f203b7505f1fb/node_modules/playwright`).
- Rapport (kort, norsk): filer, API-endringer, skjemaendringer, hva som er testet, og hva som gjenstår.

## Logg
- 2026-10-29: Planen laget. Runde 1 startet (oppgave 1, 2 og 3).
- 2026-10-29: #6 ferdig. Runde 2 er ferdig. Runde 3 venter på modellvalg fra brukeren.
- 2026-10-29: #7 ferdig. worker-3 venter på ny oppgave.
- 2026-10-29: #4 ferdig. worker-2 venter på ny oppgave (modellvalg avklares med brukeren).
- 2026-10-29: #5 ferdig (med skarpere hovedbilde). worker-1 får #6.
- 2026-10-29: #3 ferdig. worker-3 får #7. Runde 1 er ferdig.
- 2026-10-29: #2 ferdig. worker-2 får #4.
- 2026-10-29: #1 ferdig. worker-1 får #5 og deretter #6 (begge bygger på plantesiden, så de holdes hos samme arbeider).
