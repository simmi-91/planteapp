# Arbeidslogg

Hva som er gjort, av hvem og hvorfor. Nyeste øverst. Koordinatoren fører loggen når en leveranse er gjennomgått og ført inn (på `main` fra 2026-11-02, før det på `v2`).
Oppgavene og status står i `docs/PLAN.md`.

## 2026-11-02

### #22 Vekk-opp-dato med forslag (worker-15, Sonnet) ✅
- `GET /plants/:id/wake-suggestion` (`lib/wakeSuggestion.ts`): årsplan → Gemini (art, levetid, notater, sted, by, målt klima og laveste temperatur siste år) → regel (ute 1. april, løk ute 1. mars, inne 1. mars). Fram i tid, høyst 14 måneder, bufret et døgn. AI-feil gir regel, aldri feil til brukeren.
- `PATCH /plants/:id/wake-date` for planter i dvale (oppdaterer vekk-opp-planen). «Endre vekk-opp-dato» og forslagsboks med kilde, begrunnelse og «Se etter» i begge arkene.
- **Testet**: regel, datovalidering, zod, kilderekkefølge; ekte Gemini for Påskelilje (15. mars 2027 fra AI; 1. februar fra årsplanen når den finnes). Påskelilje satt tilbake.
- **Koordinator**: kildenavnene rettet til avtalen (`årsplan`/`ai`/`regel`).

### #23 Forslag om dvale, arkivering og vekking ute (worker-16, Sonnet) ✅
- `lib/dormancyCore.ts` (høst: snitt under 5 °C siste 7 dager eller frost; vår: over 8 °C), `lib/dormancy.ts`, `POST /dormancy-suggestions/dismiss`, `dormancySuggestions` i `GET /tasks`, linje i morgenvarselet.
- Ny tabell `planteapp_suggestion_dismissals` (migrering `0009_dvaleforslag`, ren tilføyelse).
- Ett samlekort på I dag («Forslag for planter ute»), høyst 3 rader før «Vis alle», knapper Dvale / Arkiver / Vekk opp og «Ikke ennå».
- **Testet**: enhetstester for høst/vår/frost/lite data/levetid/vekk-opp-dato; koordinator testet samlet med syntetisk kald uke på Balkong (Klatrevillvin og Pipeløk → dvale, ettårige → arkiver) og at påskeliljens forslag kommer fra årsplanen. Testdata slettet.


### Runde 7: dvale startet 13:13 (koordinator)
- #22 vekk-opp-dato med forslag (worker-15, **Sonnet**) og #23 forslag om dvale/arkivering/vekking ute (worker-16, **Sonnet**). Begge regelstyrte mot fast API-avtale i `docs/PLAN.md`, så Opus trengs ikke.
- Ukommitterte endringer i hovedmappen (håndvalg bare på I dag, «Vann nå») gitt arbeiderne som grunnlags-patch, så de bygger på riktig kode.


### #20 Hetebølge og #21 melding om gamle Netatmo-målinger (koordinator) ✅
- **Hetebølge** (`lib/heatCore.ts`, `heatStatus`/`heatPlaces` i `lib/climateSummary.ts`): snittet av de 3 siste hele dagene sammenlignes med medianen av de 60 dagene før (stedets eget normalnivå, så jevnt varme rom ikke telles dobbelt med læringen). +3 °C = «varmere enn vanlig» (intervall ×0,8), +5 °C = «hetebølge» (×0,65). Ikke hete under 25 °C inne / 20 °C ute. Gjelder bare vanning, og slutter av seg selv når det kjøles ned.
- **Varsel**: kort øverst på I dag per sted («Hetebølge i Kontor: 30 °C i snitt siste 3 dager, normalt 24 °C. Vanningsintervallet er 35 % kortere for 5 planter …»), linje i morgenvarselet, og i «Hvorfor disse intervallene?».
- **Gamle målinger**: melding på I dag når Netatmo er tilkoblet og siste vellykkede henting er mer enn 2 døgn gammel (eller aldri), med siste feil og lenke til Netatmo-siden. Forbigående feil vises ikke.
- **API**: `GET /tasks` har `heat: [{ locationId, name, level, recent, normal, delta, factor, plants }]`.
- **Testet**: 4 nye tester (terskler, minimum, ufullstendig dag, push-tekst), 113 totalt. Lokalt med syntetisk hetebølge i Kontor (30 mot 24 °C): varsel, kortere intervall (vinter 10 → 7 dager), forklaring og melding om gamle målinger i lys og mørk. Testdata slettet.


### #19a Målt luftfuktighet styrer dusjing, og målte tall til AI (worker-13, Sonnet) ✅ – runde 6 ferdig
- **Dusjing** (`mistingDecision` i `lib/plan.ts`, `DRY_HUMIDITY = 45`): ute → aldri; sone satt til «høy»/«lav» for hånd gjelder; ellers målt snitt siste 14 dager (minst 7 dager med data) — under 45 % gir dusjing; uten målinger: kalenderen oktober–april. Sone med «normal» lar målingen bestemme.
- **«Hvorfor disse intervallene?»** forklarer dusjingen: «Luften er tørr: 38 % siste 14 dager», «Fuktig nok (52 %), ingen dusjing nå», «Fyringssesong (ingen målinger)».
- **AI-plan, «Hvor kan den stå?» og diagnose** får linjen «Målt siste 30 dager (Netatmo): 22,5–25,5 °C, snitt 23,6 °C; fuktighet 33–43 %, snitt 38 %» (utelates uten målinger).
- **Filer**: `lib/climateSummary.ts` (snitt per sted, én spørring for alle steder), endringer i `due.ts`, `plan.ts`, prompt-filene og rutene som henter data.
- **Testet**: alle grener av dusjingsregelen, forklaringstekstene, prompt-linjene, DB-tester med syntetiske data, og live mot API (38 % → dusjing, 55 % → ingen). 109 tester grønne. Koordinator sjekket forklaringen i nettleseren og markerte antakelsene i `climate.ts` som bekreftet.


### #19b Klimakort og frost målt på balkongen (worker-14, Sonnet) ✅
- **Klimakort** (`components/ClimateCard.tsx`, skalering i `src/shared/climateChart.ts`): siste 30 dager som min–maks-bånd med snittlinje og stiplet fuktighet, og «Akkurat nå» fra modulen. Sammenleggbart under hvert sted på Steder-siden, én linje på plantesiden («Klima i Stue: 22–26 °C, snitt 23,7 · fuktighet 38 %»).
- **Frost målt i natt**: `NetatmoModule` har `minTempToday`/`maxTempToday` fra `dashboard_data`. `GET /weather/measured` (buffer 10 min, tom liste uten tilkobling) gir ute-steder med modul. Værkortet viser «Balkongen: 4,6 °C nå, laveste i natt −1,2 °C (målt)» og rødt varsel ved 0 °C eller lavere. Morgenvarselet får linjen «Balkongen målte −2 °C i natt».
- **Testet**: tester for flating, målt-logikk, push-linje og grafskalering (98 totalt), Playwright 360px lys/mørk med syntetiske data og mockede svar. Data ryddet.
- **Gjenstår**: ekte data i prod; `min_temp` i sanntidsdataene er ikke sett med ekte Netatmo-svar.
- **Bekreftet 2026-11-02**: døgnskillet i #18 stemmer med Netatmo-appen (Soverom 1. nov 21,3 / 22,2 °C).


### #16 Netatmo-tilkobling (worker-10, Opus) ✅ – runde 5 ferdig
- **`lib/netatmoCore.ts`** (uten db og env, testbar): AES-256-GCM-kryptering (`v1:iv:tag:chiffertekst`), fornyelse når tokenet utløper innen 5 min, ny refresh-token lagres med en gang, én fornyelse om gangen per bruker, ett nytt forsøk ved avvist token, `invalid_grant` → 401 og `lastError`. Authorize-URL, state-sjekk (tidskonstant) og flating av getstationsdata (NAMain, NAModule1 ute, NAModule4 inne).
- **`lib/netatmo.ts`**: samme grensesnitt som før. `netatmoGet` returnerer hele JSON-svaret (`{ body, … }`). Tokens per bruker i `netatmo_accounts`.
- **Ruter** (`routes/netatmo.ts`): status, connect (state i HttpOnly-cookie i 10 min), callback, lim inn token, koble fra, moduler. Mangler oppsett → 503 med variabelnavn. `locations` tar `netatmoModuleId/netatmoDeviceId` (MAC, små bokstaver).
- **Testet**: 15 nye tester (kryptering, fornyelse med samtidige kall, invalid_grant, state, flating), curl av alle ruter med lokale nøkler. Koordinator samlet `/netatmo`-rutene under én innloggingssjekk og testet status, connect-redirect, 409 uten tilkobling og innstillingssiden mot ekte server. 90 tester grønne.
- **Flere brukere**: Client ID/secret identifiserer appen; hver bruker kobler til sin egen Netatmo-konto og får egne tokens og data.
- **Gjenstår**: ekte innlogging, «lim inn token» og moduler mot Netatmo (prod, siden Redirect URI er prod-adressen).


### #18 Daglige klimadata (worker-12, Sonnet) ✅
- **Innhenting** (`lib/climate.ts`, rene funksjoner i `lib/climateCore.ts`): `getmeasure` med `scale=1day` per sted med modul. Første gang 365 dager bakover, deretter fra siste dato minus 2 dager. Upsert i `climate_daily` per sted og dato.
- **Sesongsnitt**: `tempSummerAvg` (mai–september) og `tempWinterAvg` (oktober–april) på stedet oppdateres fra siste 365 dager når sesongen har minst 14 dager.
- **Tikker**: hvert 10. minutt, kjører én gang per døgn etter 03:30 i brukerens tidssone, høyst ett nytt forsøk i timen ved feil. Feil i ett sted stopper ikke de andre. `lastSyncAt`/`lastError` på kontoen.
- **API**: `POST /netatmo/sync` → `{ locations, days }`, `GET /locations/:id/climate?days=30`.
- **Antakelser** som verifiseres med ekte data: dagens tidsstempel er dagsstart i stasjonens tidssone; `temperature`/`humidity` ved `1day` er døgnsnitt.
- **Testet**: 14 tester (parsing med hull, dato rundt midnatt og sommertid, valg av startdato, sesongsnitt, hovedstasjon uten `module_id`, `syncUser` mot lokal DB med falsk API og opprydding). Totalt 75 tester grønne.
- **Koordinator**: sjekket at `parseMeasure` venter hele JSON-svaret (`{ body }`) og ga worker-10 beskjed om at `netatmoGet` må returnere det.


### #17 Netatmo-innstillinger (worker-11, Sonnet) ✅
- **Side** `/innstillinger/netatmo` med lenke fra Innstillinger. Tre tilstander:
  - **Ikke satt opp:** fire nummererte steg, Redirect URI og `openssl rand -base64 32` med kopier-knapp, og hvilke av de tre variablene som mangler (aldri verdier). Forklarer at `NETATMO_ENC_KEY` er brukerens egen nøkkel, ikke fra Netatmo.
  - **Klar:** «Koble til Netatmo», og sammenleggbart «Alternativ: lim inn token» (Refresh Token fra Token generator, scope `read_station`).
  - **Tilkoblet:** status, «Hent data nå», «Koble fra»; modulene med temperatur, fuktighet, alder og batteri; og velger av modul per sted med forslag etter navn og advarsel når et ute-sted har innemodul.
- `?tilkobling=ok|feil&melding=` vises og fjernes fra URL-en. Norske feiltekster for 400/401/409/502/503.
- **Testet** mot mockede svar i Playwright (360px, lys/mørk, høyre/venstre). Ekte test gjenstår til #16 og #18 er inne.


### Runde 5: Netatmo startet (koordinator)
- Grunnlag committet på `main` (`f44de13`): migrering `0008_netatmo` (tabellene `netatmo_accounts` med krypterte tokens og `climate_daily`, og modul-ID på steder), env `NETATMO_CLIENT_ID/SECRET/ENC_KEY`, og fast grensesnitt i `lib/netatmo.ts`. API-avtalen står i `docs/PLAN.md`.
- worker-10 (**Opus**) #16 tilkobling: OAuth, token-innliming, kryptering og fornyelse. worker-11 (**Sonnet**) #17 innstillingsside med tydelig steg-for-steg. worker-12 (**Sonnet**) #18 daglige klimadata.
- Opus på tilkoblingen fordi den har sikkerhet (tokens, kryptering, OAuth-state) og fornyelse med rotasjon; Sonnet på UI og datainnhenting som følger en fast avtale.

## 2026-10-29

### #12 AI-pleieplan (worker-7, Opus) ✅ – planen er ferdig
- **«Lag AI-plan» / «Lag ny plan»** i pleieplan-kortet, **«Lag ny plan for nye forhold?»** etter Flyttet, Tatt inn, Plantet ut og Ompottet, og **«Foreslå plan med AI»** for ny plante.
- **Prompt**: art, status, rom og sone (alle felt), potte og jord, dato, årstid og by, nåværende plan med læring og justeringer, 60 dagers logg komprimert, gjødselregisteret (bare navn derfra godtas) og forrige plan forkortet. Dusjing bare når arten trenger fuktig luft der den står, alltid med begrunnelse.
- **Forslaget** vises som forskjell per type med begrunnelse, og tas bare i bruk når brukeren krysser av og trykker «Bruk planen». Lagres i schedules og `plants.aiPlan`, læringen nullstilles der intervallet endres, og milepælen «Ny plan» kan angres med tilbakestilling.
- **Gjødselhvile**: «ikke gjødsle nå» lagres som 90 dager (vises som «hvile» i arket), så gjødsling ikke slås helt av når den bare skal hvile.
- **API**: `POST /plants/:id/ai-plan`, `/ai-plan/apply`, `POST /plants/ai-plan/draft`.
- **Testet**: 6 ekte Gemini-kall, 9 tester med lagret svar, Playwright (feil, mock lys/mørk, ekte forslag med delvis godkjenning, angre, ny plante). Koordinator testet forslaget for Fredslilje i den sammenslåtte koden (2,6 s).
- **Koordinator**: løste konflikter i `index.ts` og `PlantForm.tsx`, la inn tidsgrense på 45 s i `gemini.ts` (overbelastet Gemini ga 43 s venting).
- **Gjenstår**: «Hvorfor disse intervallene?» viser gjødselhvile som «hver 90. dag». Ny plante får ikke sesongintervaller fra utkastet (bruk «Lag AI-plan» etterpå).

### Planen er ferdig (koordinator)
- Alle 15 oppgavene i `docs/PLAN.md` er levert, gjennomgått og committet på `v2`. Brukeren pusher selv.

### #15 Lysmåler og «Hvor kan den stå?» (worker-9, Opus) ✅
- **Lysmåler** (`components/LightMeter.tsx`, utregning i `src/shared/light.ts`): «Mål lys» i sone-skjemaet. Bakkameraet måler midtfeltet i 2 sekunder. Med låsbar eksponering regnes lux fra lukketid og ISO, ellers fra lysstyrken (merket «grovt anslag»). Kategorier: mørkt < 500, skygge 500–2 500, indirekte 2 500–10 000, sol > 10 000 lux. «Bruk» fyller lys og lux sommer/vinter etter måned.
- **«Hvor kan den stå?»** (`components/PlacementSheet.tsx`, `lib/placement.ts`): AI-en rangerer alle sonene som god / ok / dårlig med begrunnelse, nåværende sone merket. «Flytt hit» lager milepælen Flyttet, med Angre.
- **API**: `POST /plants/:id/placement` (lagrer ingenting).
- **Testet**: 4 ekte Gemini-kall (fornuftig rangering av alle 10 sonene), Playwright med falskt kamera (bare lysstyrke, låst eksponering, kamera nektet), flytt og angre, mock og 429, 360px lys/mørk. 54 tester totalt. Data satt tilbake.
- **Koordinator**: løste rutekonflikt i `index.ts` mot #13, sjekket knappene på plantesiden og «Mål lys» i sone-skjemaet.
- **Gjenstår**: ekte måling på telefon over HTTPS for å se om grensene treffer.

### Pause: bruksgrensen nærmer seg (koordinator)
- Brukeren fikk varselet «approaching session usage limit». worker-7 (#12) og worker-9 (#15) fikk beskjed om å stoppe på et trygt punkt, rydde testdata og rapportere. Ingen nye arbeidere startes. Planlagt fortsettelse kl. 18:35.
- Begge stoppet med ryddet database og stoppede dev-servere. Koden er skrevet og typecheck/tester er grønne, men nettlesertester og build gjenstår:
  - **#12**: Playwright-stegene for feilmelding, mørkt tema, ark med ekte AI, angre, «Lag ny plan for nye forhold?» og «Foreslå plan» i ny plante (ca. 3 Gemini-kall).
  - **#15**: sjekken av lysvalget etter «Bruk» i lysmåleren, resten av lysmåler-testene og «Hvor kan den stå?» i nettleseren.

### #13 Diagnose med chat (worker-8, Opus) ✅
- **Side** `/planter/:id/diagnose` (lenke ved «+ Hendelse»): 1–3 bilder og beskrivelse, «Analyser». Viser frisk/syk, diagnose, årsak, behandling, forebygging og alvorlighet.
- **Chat**: oppfølgingsspørsmål som kjenner bildene, planten, plasseringen og loggen (svarte riktig på når den sist ble vannet).
- **Lagre i loggen**: milepælen Diagnostisert i v1-formatet, med kort sammendrag av samtalen. Bildene blir en del av galleriet og koblet til hendelsen.
- **Bilder** ligger midlertidig i `os.tmpdir()` til de lagres, og ryddes ellers når siden forlates eller etter et døgn.
- **Prompt**: art, status, rom og sone (lys, luftfuktighet, ute/inne, regn), potte og jord, plan, sesong og by, siste 42 dagers logg med gjødsel, de 5 siste diagnosene.
- **API**: `POST /plants/:id/diagnose`, `/diagnose/chat`, `/diagnose/save`, `DELETE /plants/:id/diagnose/:diagnoseId`. Ingen skjemaendringer.
- **Testet**: 6 ekte Gemini-kall (Flamingo med bilde, chat, lagring), feiltilfeller, Playwright hele flyten og venstrehånd, 8 tester. Data satt tilbake.
- **Koordinator**: løste rutekonflikt i `index.ts` mot #14, åpnet siden i nettleseren.
- **Gjenstår**: ikke testet på ekte mobil. Frisk plante lagres som «Diagnostisert» (v1 brukte «friskmeldt»).

### #14 Gjenkjenning av plante og frøpose (worker-9, Opus) ✅
- **Ny plante**: «Gjenkjenn fra bilde» og «Les frøpose» øverst i skjemaet. Arket viser forslaget med sikkerhet (advarsel ved lav), 2–3 alternativer å velge mellom, og «Legg bildet til plantens bilder».
- **Fyller ut**: navn, vanlig navn, latinsk navn, levetid og notater. Frøpose gir «Tomat 'Gardener's Delight'» og såtips (såing, forkultivering, utplanting, avstand, modningstid) i notatene. Prompten får by og måned.
- **API**: `POST /identify/plant` og `POST /identify/seed-packet` (bilde skaleres til 1600 px før Gemini). Ikke en plante/frøpose på bildet gir 422.
- **Testet**: 5 ekte Gemini-kall (Physalis og Pilea riktig, frøpose lest riktig, kvittering og feil type gir 422), 9 tester, Playwright 360px med mocket svar. Ingen testdata igjen.
- **Gjenstår**: lagring av ny plante med det gjenkjente bildet er ikke testet ende til ende (samme opplasting som skjemaets andre bilder).

### Runde 4 startet, felles Gemini-klient (koordinator)
- `src/server/lib/gemini.ts`: kaller Gemini bare fra serveren, JSON-svar valideres med zod (ett nytt forsøk ved ugyldig svar), grense 60 kall per bruker per time, tydelige feil for manglende nøkkel og brukt kvote. Testet live med `gemini-3.1-flash-lite` og `gemini-3.5-flash`.
- `GEMINI_MODEL` i env (standard `gemini-3.1-flash-lite`, samme som v1).
- Tre arbeidere på **Opus** (brukeren var på 50 % av grensen): worker-7 #12 AI-pleieplan, worker-8 #13 diagnose, worker-9 #14 gjenkjenning.

### #10 Masseregistrering og sveip (worker-4, Sonnet) ✅
- **Sveip** (`components/Swipeable.tsx`): mot tommelsiden fullfører, bort fra den utsetter (bare på I dag). Med venstrehånd fullfører sveip mot venstre. Terskel min(90 px, 35 %), fjærer tilbake under terskel, vertikal scroll beholdes. Brukes på oppgavelinjer og potterader.
- **Masseregistrering**: «Velg flere» på I dag og i plantelista, velg planter (også alle i et rom), så ett stell (vanning, gjødsling med gjødselvalg, dusjing, annet) og dato. Planter med plan følger planen, andre får bare hendelsen. Én toast med Angre.
- **API**: `POST /tasks/bulk` (`bulkCare()` i `lib/care.ts`).
- **Testet**: curl og Playwright med høyre- og venstrehånd (terskel, fullfør, utsett, angre, velg flere). Data satt tilbake. Koordinator løste konflikt mot #11 og testet sveip med venstrehånd.
- **Gjenstår**: ekte berøringssveip på telefon er ikke testet (Playwright bruker mus).

### #11 Vær (worker-6, Sonnet) ✅
- **Værkort** på I dag: i dag og 3 dager frem fra met.no (min/maks, nedbør, symbol), sammenleggbart, «Værdata: MET Norway». Tom tilstand lenker til innstillingene.
- **Frost**: under 2 °C de neste 48 timene gir varsel med antall uteplanter («Frost natt til fredag (−3 °C): 5 uteplanter»), også som linje i det daglige push-varselet.
- **Regn**: minst 5 mm ventet de neste 24 timene gir forslag om å hoppe over vanning for regnutsatte uteplanter, med Angre. (met.no compact har ikke passert nedbør.)
- **Sted**: «Sted for værvarsel» i Innstillinger med «Bruk min posisjon» og stedssøk (Nominatim, maks 1/s).
- **API**: `GET /weather`, `/weather/search`, `/weather/reverse`. `PATCH /settings` tar `latitude`/`longitude`. Buffer i minnet per posisjon i opptil 1 time.
- **Testet**: live met.no og Nominatim, frost/regn med lagret met.no-respons (6 tester) og mocket API i Playwright. Koordinator testet kortet mot live met.no med Oslo og satte posisjonen tilbake.
- **Koordinator**: løste importkonflikt i Today.tsx (værkort øverst, vannkanne under).
- **Brukeren må**: velge sted under Innstillinger → Sted for værvarsel (posisjonen er ikke satt).

### #9 Samle oppgaver og ferie (worker-5, Sonnet) ✅
- **Samle**: minst 3 gjødslinger eller dusjinger med frist i dag … i dag+4 gir forslaget «Samle gjødsling til søndag (3)». Måldag = seneste frist, maks 3 dager etter den tidligste. Bruker utsett med ny `until`-dato, kan angres og avvises (husket per dag).
- **Ferie per plante**: knapp «Ferie / vanningssystem» på plantesiden (`POST /plants/:id/vacation`). I dag viser «På ferie: N planter».
- **Borte**: ny seksjon i Innstillinger med fra/til-dato. Mens du er borte vises ingen vanning, gjødsling eller dusjing og ingen daglig push. Etter hjemkomst: «Velkommen hjem: N oppgaver ventet» i 3 dager.
- **Skjema**: `user_settings.away_from` og `away_until`, migrering `0005_ferie-hjemme.sql` (ADD COLUMN).
- **Testet**: API (utsett med dato, borte-periode, hjemkomst, ferie av/på, validering), Playwright 360px lys/mørk/venstrehånd. 6 nye tester. Data satt tilbake.
- **Koordinator**: løste importkonflikt i Today.tsx mot #8, flyttet samle-logikken til `src/shared/gather.ts` (brukes av både klient og server, så klienten ikke importerer serverkode), testskriptet tar med `src/shared/*.test.ts`.
- **Ikke testet**: hopp over push i nettleser (push er av lokalt).

### #8 Vannkanne, «vannet også», gjødsling per potte (worker-4, Sonnet) ✅
- **Vannkanne**: chip på I dag («Vannkanne: <gjødsel>»). Når den er på, tar avkrysning av vanning med gjødslingen for samme plante hvis den forfaller innen 3 dager. Merket med gjødselikon, én toast og én Angre for begge. Valget huskes på enheten til dagen er over.
- **«Vannet også»** i langt-trykk-arket for gjødsling når vanningen forfaller innen 2 dager. På som standard for flytende gjødsel.
- **Gjødsling per potte**: forfalte gjødslinger for minst to planter i samme potte blir én rad («Eco-pot · 2 planter · Gjødsling»).
- **Filer**: `components/WateringCan.tsx`, `components/DoneSheet.tsx` og `lib/useLongPress.ts` (flyttet ut av Today.tsx), `lib/wateringCan.ts`. `DueTask` har fått `potId` og `potName`.
- **Testet**: Playwright mot lokale data (Eco-pot, vannkanne med 18 rader, «vannet også» med ulike gjødseltyper, angre). Data satt tilbake. Koordinator sjekket venstrehånd i mørk modus.
- **Gjenstår**: potterader og gjødselikon vises ikke i Kommende.

### Runde 3 startet 13:45 (koordinator)
- Tre nye arbeidere på **Sonnet** (billigere enn Opus): worker-4 #8 vannkanne og gjødsel per potte, worker-5 #9 samle oppgaver og ferie (eier skjemaet), worker-6 #11 vær.
- Brukerens kvoteregel: ved ~90 % av 5-timersgrensen startes ingen nye arbeidere (høyst én), og aktive arbeidere pauses på et trygt punkt. Planlagt fortsettelse kl. 18:35 (grensen nullstilles 18:30).

### #6 Arkiv og dvale (worker-1) ✅
- **Arkiv**: «Arkiver» med dato og notat, «Gjenopprett». Arkivnotatet vises på plantesiden. Logges som milepælene «Arkivert» og «Gjenopprettet».
- **Dvale**: «Sett i dvale» med vekk-opp-dato (forslag fra v1-planens årsplan, f.eks. 1. februar for Påskelilje), «Vekk opp». Vekk-opp-oppgaven dukker opp på I dag på datoen, og fullføring der vekker planten (angre legger den tilbake i dvale).
- **Tilbakestilling**: alle fire kan settes tilbake ved å slette milepælen, med mekanismen fra #5. Felles logikk i `lib/lifecycle.ts`.
- **API** (`routes/plantStatus.ts`): `POST /plants/:id/archive|unarchive|dormancy|wake`, `wakeSuggestion` i `GET /plants/:id`. `GET /plants/options` er fjernet (klienten bruker `/locations` og `/pots`).
- **Testet**: alle overganger og tilbakestilling, vekk-opp fra I dag og angre, 360px lys/mørk. Data satt tilbake.
- **Koordinator**: løste importkonflikt i `lib/care.ts` mot #7 (læring og vekking ligger begge i fullføringen), flyttet «Rediger» inn på knapperaden med «Vekk opp»/«Arkiver» på tommelsiden.
- **Gjenstår**: endret dato på en arkivert-milepæl flytter ikke `archivedAt`.

### #7 Smart plan: læring og forklaring (worker-3) ✅
- **«Var jorden tørr?»** vises når vanning fullføres minst 2 dager før fristen (Ja → ×0,9, svaret i `soilWasDry`). **«Er jorden fortsatt fuktig?»** ved utsett av vanning (Ja → ×1,08). Faktoren holdes mellom 0,6 og 1,6. Vanlig trykk på eller etter fristen spør ikke, og spørsmålet blokkerer ikke.
- **Angre** tar også læringen tilbake, både for fullføring og utsett.
- **Forklaring** på plantesiden under «Hvorfor disse intervallene?»: grunnintervall, sesong, læring i prosent, midlertidige justeringer. «Nullstill læring» når faktoren ikke er 1.
- **API**: `POST /tasks/learn`, `GET /plants/:id/plan`, `POST /plants/:id/schedules/:scheduleId/reset-learning`.
- **Filer**: `lib/learning.ts`, `lib/plan.ts` (intervallmatematikk flyttet hit fra `due.ts`), `routes/plantPlan.ts`, `components/LearnPrompt.tsx`, `components/PlanExplanation.tsx`. 14 tester.
- **Testet**: alle svar og feilkoder, angre, nullstill, Playwright på I dag. Data satt tilbake (alle faktorer 1.00).
- **Koordinator**: løste importkonflikt i `index.ts`, koblet `PlanExplanation` inn i pleieplan-kortet som en sammenleggbar seksjon.
- **Gjenstår**: serveren sjekker ikke selv at vanningen var minst 2 dager før fristen (klienten avgjør).

### #4 Ny plante og rediger plante (worker-2) ✅
- **Sider**: `/planter/ny` og `/planter/:id/rediger` (`PlantForm.tsx`). Navn, arter, levetid, sone (per rom), potte (egen, delt eller i bakken), jord, notater, pleieplan med intervall og av/på for vanning, gjødsling og dusjing, valgfri dato for ompotting og hypping.
- **Bilder**: «Ta bilde» og «Velg bilde», 128/512/1600 webp med EXIF-rotasjon, sett som forside, slett (filene slettes også). Maks 20 MB.
- **Flytting**: endret sone eller potte i redigering lagres som milepæl («Flyttet» / «Ompottet») med før/etter. Bryter for å la være ved rene rettelser.
- **API** (`routes/plantEdit.ts`): `GET /plants/:id/edit`, `POST /plants`, `PATCH /plants/:id`, `POST /plants/:id/photos`, `DELETE /plants/:id/photos/:photoId`.
- **Felles bildekode** i `lib/images.ts`, brukt av både opplasting og v1-importen.
- **Testet**: 36 API-kontroller, Playwright for ny plante, rediger, flytt og bilder, 360px lys/mørk/venstrehånd. Data satt tilbake (42 planter, 41 bilder). Koordinator løste importkonflikter mot #3 og #5, og sjekket at importen fortsatt virker.
- **Gjenstår**: HEIC fra iPhone støttes ikke hvis sharp mangler libheif. «Rediger» står under tittelen, ikke på tommelsiden. Lokalt ligger 41 sett gamle bildefiler fra første import (før tabellprefikset) uten rad i databasen.

### Avbrudd: bruksgrense (koordinator)
- Alle tre arbeiderne stoppet midt i #4, #6 og #7 da bruksgrensen ble nådd. Arbeidet lå urørt i worktreene, og den delte databasen var ren (495 events, 42 planter, ingen utsettelser eller læring).
- Etter at grensen ble nullstilt fikk alle beskjed om å fortsette der de slapp.

### #5 «+ Hendelse» og skarpere hovedbilde (worker-1) ✅
- **Milepæler**: «+ Hendelse» på plantesiden med 13 maler. Dato med dag eller bare måned, notat, forhåndsvalgte handlinger. Flyttet/Tatt inn/Plantet ut spør om sone, Ompottet om potte (felles, egen eller i bakken) og jord.
- **Endringer** lagres som før/etter i `events.changes` og oppdaterer planten i samme transaksjon. Sletting kan sette planten tilbake hvis feltene ikke er endret siden.
- **Midlertidige justeringer**: Ompottet → ingen gjødsling i 6 uker, Kraftig beskåret → vanning ×1,5 i 4 uker, Plantet ut → vanning ×0,7 i 2 uker. Vises øverst i pleieplanen. Ompottet nullstiller også en planlagt ompotting (gjenopprettes ved sletting).
- **Logg**: trykk på en hendelse for å endre eller slette. Stell kan slettes, ikke endres.
- **API**: `POST/PATCH/DELETE /plants/:id/events`, `GET /plants/options` (soner og potter), `adjustments` i `GET /plants/:id`.
- **Bilde**: hovedbildet bruker `srcSet` 512w/1600w, så skarpe skjermer får 1600. Galleri og lister er uendret.
- **Testet**: opprett/rediger/slett med og uten tilbakestilling, justeringer påvirker fristen, 360px lys/mørk. Koordinator sjekket malarket og at hovedbildet henter 1600. Data satt tilbake.
- **Gjenstår**: endringer i sone/potte kan ikke redigeres i etterkant (slett og lag på nytt). Foto på hendelser kommer med #4.

### #3 PWA og push (worker-3) ✅
- **PWA**: `public/manifest.webmanifest`, håndskrevet `public/sw.js` (ingen caching), ikoner 192/512/maskable/apple-touch/badge laget med `scripts/make-icons.ts` (`pnpm icons`).
- **Push**: `web-push` med VAPID (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`). Uten nøkler er push av og serveren logger det. API `/push/key|subscribe|unsubscribe|test|action`.
- **Daglig samlevarsel**: tikker hvert minutt (`lib/push.ts`), ett varsel per bruker per dag etter `notifyTime` i brukerens tidssone, bare hvis noe forfaller. Knappene «Vannet ✓» (fullfører dagens vanning, source `push`) og «Utsett». Abonnementer som svarer 404/410 slettes.
- **Skjema**: `userSettings.lastNotifiedOn`, migrering `0004_push-varsel-sendt.sql` (ADD COLUMN).
- **Refaktor**: fullfør/utsett trukket ut i `lib/care.ts`, brukt av både `/tasks` og push-knappene. `pnpm test` med 5 tester for tidspunkt, sommertid og varseltekst.
- **Innstillinger**: seksjon «Varsler» (på/av på denne enheten, tidspunkt, testvarsel).
- **Testet**: falsk push-tjeneste over HTTPS (varsel sendt én gang, 410 ryddet, ingen dobbel push etter omstart), SW-fetch sender sesjonscookien, knappene fra SW. Testdata ryddet (20 push-vanninger angret, utsettelser fjernet).
- **Ikke testet lokalt**: ekte abonnement og installering på Android, må prøves mot domenet.
- **Koordinator**: løste konflikter i `main.tsx`, `Settings.tsx` og `index.ts` (behold begge), sjekket at I dag fortsatt gir 54 oppgaver.
- **Brukeren må**: legge VAPID-nøklene i `/var/www/planteapp/.env`.

### #2 Innstillinger: steder, soner, potter, gjødsel (worker-2) ✅
- **Sider**: `/innstillinger/steder`, `/innstillinger/potter`, `/innstillinger/gjodsel`, med lenker fra Innstillinger. Alle felt redigeres i bunnark. Sone har luftfuktighet (styrer dusjing). Rekkefølge med opp/ned. Standardgjødsel velges på gjødselsiden.
- **API**: `/locations` (+ soner, reorder), `/zones/:id`, `/pots`, `/fertilizers?all=1` med POST/PATCH/DELETE. Sletting av noe i bruk gir 409 med antall, `?force=1` sletter likevel. Brukt gjødsel kan ikke slettes, bare settes inaktiv. `PATCH /settings` tar `defaultFertilizerId`.
- **Testet**: 44 API-kontroller, tvangssletting med midlertidig plante, nettleser 360px lys/mørk/venstrehånd. Data satt tilbake (før/etter identisk).
- **Koordinator**: løste konflikt i `src/server/index.ts` mot #1, flyttet «+ Ny …»-knappen under tittelen så tittelen ikke brytes i venstrehåndsmodus.
- **Gjenstår**: ferie på potter har ingen virkning før #9.

### #1 Planter: liste og detalj (worker-1) ✅
- **Liste** (`/planter`): søk på navn og latinsk navn, filter Aktive/Dvale/Arkiverte og rom, gruppert per rom, «sist stelt» for vanning og gjødsling. Filtrene ligger i URL-en.
- **Detalj** (`/planter/:id`): stort bilde (fullskjerm 1600), om planten, pleieplan med intervall og neste frist (avslåtte dempet), logg med hoppet over og milepæler, v1-diagnoser vist pent, bildegalleri.
- **API**: `GET /plants` og `GET /plants/:id`.
- **due.ts**: fristen for én plan er trukket ut i `scheduleDue()`, så I dag og plantesiden bruker samme regler. Ny `plantSchedules()`.
- **Andre filer**: `lib/plants.ts`, `lib/taskTypes.ts` (ikoner og etiketter delt med I dag).
- **Testet**: 42 planter / 11 arkivert, søk og filter, tilbake beholder filter, 360px lys og mørk, ingen konsollfeil. Koordinator sjekket at I dag gir samme antall oppgaver som før.
- **Gjenstår**: plantenavn på I dag lenker ikke til plantesiden ennå.

### Arbeidsplan og runde 1 startet (koordinator)
- Laget `docs/PLAN.md` med 15 gjenstående oppgaver i fire runder, avhengigheter og regler for arbeiderne.
- Runde 1: worker-1 tar #1 Planter, worker-2 tar #2 Innstillinger (steder, soner, potter, gjødsel), worker-3 tar #3 PWA og push.
- Arbeiderne jobber i hver sin git-worktree og committer ikke. Koordinatoren går gjennom, tester, fører inn på `v2`, logger her og committer per oppgave.

### Tidligere samme dag (før planen)
- **I dag-siden** (`1a34daf`, `3bdd77e`): oppgaver per rom og plante, fast romvelger, kort/langt trykk, hopp over forfalte, angre. Venstrehånd flytter bare knappene.
- **Dusjing** erstatter v1-«sprøyting» (vann på bladene). Vises bare inne, i fyringssesongen eller etter sonens luftfuktighet. Slått av for 10 arter som ikke trenger det.
- **Beskjæring** er ikke lenger en oppgave. Loggen beholdes.
- **Deploy og drift**: tabellprefiks `planteapp_` (prodbase deles med andre apper), `IMAGE_DIR`, pm2 starter appen direkte med node, v1-data importert i prod.
