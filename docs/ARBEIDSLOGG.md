# Arbeidslogg

Hva som er gjort, av hvem og hvorfor. Nyeste øverst. Koordinatoren fører loggen når en leveranse er gjennomgått og ført inn på `v2`.
Oppgavene og status står i `docs/PLAN.md`.

## 2026-10-29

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
