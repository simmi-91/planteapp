# Kartlegging av Planta og grunnlag for planteapp v2

**Dato:** 2026-10-28
**Grunnlag:** Fem research-arbeidere. Råfunnene med alle kilde-URL-er ligger i `docs/research/`:

| Fil | Innhold |
|---|---|
| `research/01-planta-web-research.md` | Plantas funksjoner, gratis eller premium, priser og anmeldelser |
| `research/02-planta-skjermbilder.md` | Analyse av de 9 skjermbildene: UI, navigasjon og fargepalett |
| `research/03-planteapp-v1-kartlegging.md` | Din v1: funksjoner, ytelse og datamodell, med fil:linje |
| `research/04-teknologi-push-data.md` | Push på Android, teknologistakk, plantedata-API-er, lysmåler og diagnose |
| `research/05-planta-logikk-og-flyter.md` | Hvordan Plantas pleieplan og flyter fungerer, og forslag til algoritme |

Kortversjonen står i `OPPSUMMERING.md`.

> **Valgene dine (2026-10-28)** gjelder foran anbefalingene i dette dokumentet. De står samlet i avsnitt 13. Kort sagt: Vite + React, **MySQL** (finnes allerede på serveren), **Google-innlogging**, eget domene, utvikling lokalt med deploy via GitHub Actions ved push, Gemini til AI, og import av **live-data** fra serveren.

**Sikkerhetsmerking:** ✅ bekreftet (offisielt, eller flere kilder) · 🟡 sannsynlig (én troverdig kilde) · ❓ usikkert eller motstridende · 💡 eget forslag, ikke Planta-logikk.

---

## 1. Planta i korte trekk

- Svensk app (Planta AB, Stockholm), lansert 2018. Ca. 10 millioner brukere, 4,1–4,2 i snitt på Google Play og 4,6–4,8 i App Store. Finnes på norsk bokmål og nynorsk. ✅
- Nettstedet er **getplanta.com**, hjelpesidene er support.getplanta.com. ✅
- **Forretningsmodell:** Gratisversjonen er i praksis en *vanningspåminner*. Alt «smart» ligger bak premium. ✅
- **Pris i Norge (App Store, okt. 2026):** 85–109 kr/mnd, 185–229 kr/kvartal og 209–479 kr/år. Det er mange prisvarianter, trolig A/B-testing. Prøveperioden er 3–7 dager og knyttet til årsplanen. ❓
- **Nytt i 2026:** «Quick Add», der én skanning skal gjenkjenne art, lys, potte, drenering og jord. Påstandene kommer fra selskapet og er ikke testet uavhengig. 🟡

---

## 2. Funksjoner: gratis eller premium

| Funksjon | Gratis | Premium | Sikkerhet |
|---|:-:|:-:|:-:|
| Ubegrenset antall planter og rom (sites) | ✅ | ✅ | ✅ |
| Plantesøk og pleieinfo per art | ✅ | ✅ | ✅ |
| Vanningspåminnelser | ✅ | ✅ | ✅ |
| Utsett (2 dager) og hopp over, også for flere samtidig | ✅ | ✅ | ✅ |
| Eget vanningsintervall (Custom care) | ✅ | ✅ | 🟡 |
| Foto, notater, progresjonsbilder og historikk | ✅ | ✅ | 🟡 |
| Gjødsling, ompotting, beskjæring, rengjøring, tåkesprøyting, overvintring | ❌ | ✅ | ✅ |
| Plantegjenkjenning med foto | ❌ (ev. noen få) | ✅ | ✅ / ❓ |
| Dr. Planta (diagnose) | ❌ | ✅ | ✅ |
| Lysmåler (kamera) | ❌ | ✅ | ✅ |
| Planteanbefalinger per rom | ❌ | ✅ | ✅ |
| Værvarsler (hete, frost, regn, storm) | ❌ | ✅ | ✅ |
| Care Share (familie eller plantepasser) | ❌ | ✅ | ✅ |
| Vekstlys per plante, dag/natt-temperatur per rom, registrere ompotting | ❌ | ✅ | 🟡 |
| E-posthjelp fra planteeksperter | ❌ | ✅ | ✅ |
| Ferie-modus, widgets, eksport, kalender, rotering, formering | finnes ikke | finnes ikke | ✅ |

**En viktig skjult effekt** (🟡, én Reddit-bruker 2026): Uten premium kan man ikke registrere vekstlys, ompotting og romtemperatur. Da blir vanningsplanen gradvis upresis. Brukeren fikk 18 dager mellom vanninger der det burde vært 6–8.

**Skjermbildene dine bekrefter:** banneret «Oppgrader … for å låse opp alle oppgaver» på hjemskjermen og «begrenset plantegjenkjenning» i plantelisten. Premium vises bare med gullbannere og en egen «P»-fane, aldri med hengelås.

---

## 3. Navigasjon og skjermer

**Bunnmeny (fra skjermbildene):** 4 ikoner uten tekst: **Hjem · Mine planter · Dr. Planta · Premium (P)**. Hver fane har en pilleformet fanevelger øverst.

| Skjerm | Innhold |
|---|---|
| **Hjem** | «God morgen» og antall oppgaver, med fanene *I dag* og *Kommende*. Oppgavene er gruppert per rom, og hver oppgave har rundt plantebilde, merke for forsinkelse («3m sent»), utsett-knapp og avkrysning. |
| **Bunnark «Handlinger»** | Utfør, utsett eller hopp over **alle** oppgavene i et rom på én gang. |
| **Mine planter** | Fanene *Plasser* (rom med bildecollage og antall oppgaver), *Planter* (liste med statusmerker og en prosentverdi som ikke forklares, f.eks. «70 %») og *Bilder* (fotologg med dato). |
| **Dr. Planta** | Fanen *Dr. Planta* (autodiagnose med kamera og eksperthjelp) og fanen *Utforsk* (problemleksikon med skadedyr, blader og stilker). |
| Ikke med i skjermbildene, men kjent fra nettet | Plantedetalj (pleieinfo, plan, historikk med filtre, innstillinger), veiviser for ny plante, romdetalj, lysmåler, innstillinger, ønskeliste og «Graveyard» for døde planter. |

**Onboarding (🟡):** Quiz (hvor plantene står, mål, antall planter, ferdighetsnivå), deretter tillatelser (posisjon og varsler), registrering og **betalingsmur rett etter quizen**.

---

## 4. Slik fungerer pleieplanen

Planta har **aldri publisert formler eller tall**. Det står bare «30+», og senere «100+», parametere. Det som er kjent:

### 4.1 Hva vanningsintervallet bygger på ✅
Kildene oppgir retningen på effekten (oftere eller sjeldnere), men ingen tall.

| Faktor | Effekt |
|---|---|
| Planteart (grunnverdi) | Ørkenplante → sjeldnere, tropisk → oftere |
| Årstid, dagslengde og posisjon | Vinter → sjeldnere (dvale) |
| Live vær | Hetebølge → oftere. Regn teller som vanning for utendørsrom uten tak. |
| Romtemperatur (normal 18–24 °C) og luftfuktighet (lav 10–40 %, normal 40–60 %, høy 60–80 %) | Varmt eller tørt → oftere |
| Lys i rommet og avstand til vindu, sett opp mot plantens behov | Mer lys enn behovet → oftere |
| Vekstlys (timer per døgn, standard 14) | Mer lys → oftere |
| Pottemateriale | Terrakotta → oftere, plast eller glasert → sjeldnere |
| Pottestørrelse | Liten potte → oftere |
| Drenering | **Uten hull → sjeldnere** |
| Jordtype | Luftig jord som drenerer godt → oftere |
| Nær varmeovn eller AC | Varmeovn → oftere. Nær AC slås værjustering av. |
| Plantestørrelse, sist vannet, sist ompottet | Brukes som startpunkt og for å finpusse planen |

### 4.2 Oppgaveregler
- **Neste vanning regnes fra datoen du faktisk vannet.** ✅ (bekreftet i et utviklersvar)
- **Utsett** gir ny påminnelse om 2 dager. ✅
- **Gjødsling slås sammen med vanning** samme dag og erstatter omtrent annenhver vanning. ✅
- **Ompotting setter gjødsling på pause.** ✅
- Forsinkede oppgaver blir stående og viser «X dager sent». ✅
- **Fullføre tidlig** gir spørsmålet «Var jorden tørr?». Svarer du ja, justeres planen, f.eks. «+17 % vanning», og det kommer opp en **«Reset to original»**-knapp. 🟡
- Ompottingsfrekvensen følger alder og type: ca. hvert år, sjeldnere for store planter og kaktus. ✅
- Mangler: **angre** etter fullføring, **egne gjentakende oppgaver** og muligheten til å slå av vanning for en plante. ✅

### 4.3 Spørsmål når en plante legges til 🟡
Rom → lys (eller lysmåler) → avstand til vindu → vekstlys og timer → sist ompottet → pottemateriale → størrelse og drenering → plantestørrelse → varmeovn eller AC → sist vannet → gjødseltype → foto → navn. Etterpå viser appen pleieplanen med en gang. Plantekortet viser hvor komplett profilen er («Plant info 59 % completed»), og det er trolig dette prosenttallet på skjermbildene ditt betyr. ❓

### 4.4 Forslag til egen algoritme 💡
`research/05`, kapittel 8, har en **ferdig skisse** som kan brukes direkte:
- `intervall = grunnintervall for arten × faktor for lys × potte × størrelse × drenering × jord × fuktighet × temperatur × sesong × vekstlys × læring`, begrenset til mellom 1 og 60 dager.
- Faktortabeller med konkrete tall, for eksempel terrakotta 0,8, ingen drenering 1,3 og dvale (november–januar) 1,25–2,0.
- Læring: «Jorden var tørr» gir ×0,9 og «fortsatt fuktig» gir ×1,08. Læringsfaktoren holdes mellom 0,6 og 1,6, med en nullstill-knapp.
- Vis alltid **hvorfor**: «Hver 9. dag – terrakotta (−20 %), vinter (+25 %)».

---

## 5. Premiumfunksjonene i detalj

| Funksjon | Hvordan Planta gjør det | Brukernes vurdering |
|---|---|---|
| **Plantegjenkjenning** | Foto gir art og ferdig pleieplan. | Ofte feil på samlerplanter (Hoya), og 3 av 5 feil i én anmeldelse. |
| **Dr. Planta** | Bilder (hele planten og nærbilde), så Ja/Nei-spørsmål om skadedyr, gjødsling og tørrhet. Resultatet er en diagnose med sikkerhet (f.eks. «Overvannet, 60 %») og en behandlingsplan steg for steg. «Planteklinikken» følger opp syke planter. | Ofte unøyaktig. Behandlingsplanen setter gjødsling på pause og justerer vanning. |
| **Lysmåler** | Måler med kameraet. Brukes når rom eller plante settes opp. | «Det finnes gratis lux-apper.» |
| **Care Share** | *Familie* har full tilgang. *Plantepasser* kan bare krysse av. Endringer vises i sanntid. | Brukes ved ferie. |
| **Værvarsler** | Hete, frost, regn (med «marker alle som vannet») og storm, fra over 47 000 værstasjoner. | Norske brukere melder om upresise varsler. |

---

## 6. Hva brukerne mener

**Liker:** avkrysning og påminnelser (særlig ADHD-brukere, som liker at badge-tallet blir stående), progresjonsbilder og historikk, rom- og lysoppsettet, og et rent og rolig UI.

**Klager på:**
1. Betalingsmuren («ubrukelig uten abonnement») og at det ikke finnes engangskjøp.
2. Unøyaktig vanningsplan: overvanning av sukkulenter og liten læring av utsettelser.
3. Unøyaktig gjenkjenning og diagnose.
4. Lite fleksibilitet: ingen angre, ingen egne planter eller oppgaver, ingen mulighet til å slå av vanning, og bare én type gjødselpinne.
5. Vage varseltekster («Your plant is waiting») og for mange varsler.
6. For mye ekstra (community, butikk, oppsalg).

**Ønsker seg:** selvlærende plan, ferie-modus, angre, egne oppgaver (f.eks. rotering), egne planter, bedre støtte for vekstlys, formering, kalender og eksport, og varsler med plantenavn.

> Mange av disse ønskene **har du allerede bygget i v1** (angre, ferie, egne planter, flere gjødseltyper). Se avsnitt 8.

---

## 7. Design (fra skjermbildene)

| Rolle | Ca. hex |
|---|---|
| Bakgrunn (lys salvie) | `#E6ECDD` |
| Primær mørkegrønn (tekst, knapper, «+»-knapp) | `#21452A` |
| Lysegrønn flate (søk, fanevelger) | `#D6E0C6` |
| Lime-aksent (bunnmeny, infokort) | `#C4DFA8` |
| Varsel (rosa bakgrunn / rødbrun tekst) | `#F8D7DA` / `#8B1E2B` |
| Premium (gullgradient) | `#C9B26A` → `#E8D57E` |

Pilleformer overalt, kort med stor radius (ca. 28–32 dp), runde plantebilder (ca. 56–64 dp) med statusmerke, bunnark for massehandlinger, flatt design med lite skygge, god luft og en vennlig, personlig tone («God morgen»). Fargekodene er anslått med øyet.

---

## 8. Din v1: hva den har og hvorfor den lagger

Kort her. Fullstendig tabell med fil:linje står i `research/03`, og den enkle vurderingslisten står i `planteapp-v1-funksjoner.md`.

### 8.1 Hva v1 er
Next.js 16 og React 19. **Alle plantedata kommer fra Gemini** (pleieplan per plante), og det finnes ingen egen plantedatabase. Data lagres som JSON-filer: 90 planter, 425 oppgaver og 36 bilder (29 MB). Appen er laget for både inne, balkong og ute.

### 8.2 Hva v1 har som Planta ikke har (eller tar betalt for)
Gjødselregister (NPK, «best for» og «unngå for»), vannkanne-modus, potter med flere planter, ferie og vanningssystem, samling av oppgaver («Samle gjødsling til fredag»), angre, diagnose med chat som kjenner plantens historikk, plantejournal med livssyklus, dvale med vekk-opp, utendørsplanter og grønnsaker (ettårig, hypping, herding), værvarsel fra met.no, «Hvor kan den stå?» og alle oppgavetyper gratis.

### 8.3 Hva v1 mangler sammenlignet med Planta
**Push-varsler**, strukturert plantedatabase, innebygd lysmåler, innlogging og deling, og «Var jorden tørr?»-læring.

### 8.4 Hvorfor den er treg (jeg har sjekket dette selv)
| # | Årsak | Bevis |
|---|---|---|
| 1 | **Bilder i full oppløsning (3072×4096 px, opptil 1,6 MB) vises som små miniatyrer** i alle lister. Hvert bilde tar ca. 48 MB RAM når det er dekodet. | `src/app/api/plants/[id]/photo/route.ts:24` konverterer bare til WebP, uten å skalere ned. Det er sjekket på bildene i `data/images/`. |
| 2 | **Lokalt kjører den i utviklingsmodus** (`next dev` på port 3001). *Serveren* kjører derimot prod (`next start` via pm2 på port 8031). Er laggen størst på serveren, er det nummer 1 og 3 som forklarer den. | `.next/dev` er 521 MB, og dev-loggen viser over 10 døgn sammenhengende kjøring. Prod-oppsettet står i `deploy.yml`. |
| 3 | **Hver avkryssing venter på 2–4 serverkall etter hverandre**, og hvert kall leser og skriver hele `tasks.json`. Masseregistrering gjør N slike kall. | `src/lib/store/tasksStore.ts:113-175` |
| 4 | Store komponenter (1 100–1 300 linjer) som tegnes helt på nytt ved hver endring, uten memo eller selectors. Alt rendres på klienten, og appen venter på all historikk ved oppstart. | `src/app/page.tsx`, `src/app/planter/[id]/page.tsx` |

**Konsekvens:** Nummer 1 og 2 kan trolig fikses i v1 på en kveld. Nummer 3 og 4 krever ny arkitektur.

**Merk:** Tallene for v1 i dette dokumentet (90 planter, 425 oppgaver, 36 bilder) kommer fra de *lokale dev-dataene*, ikke fra serveren.

**Feil og sikkerhetshull funnet underveis:** API-et har ingen innlogging, så Gemini-proxyen er åpen for alle som når serveren. `GET /api/settings` sender Netatmo-tokens til nettleseren. Når en duplisert plante slettes, slettes også bildet til originalen.

---

## 9. Sammenstilling: Planta, v1 og anbefalt v2

| Funksjon | Planta gratis | Planta premium | v1 | v2 (anbefaling) |
|---|:-:|:-:|:-:|---|
| Vanningsplan og påminnelser | ✅ | ✅ | ✅ (liste) | ✅ med **push** |
| Alle oppgavetyper | ❌ | ✅ | ✅ | ✅ |
| Smart plan (lys, potte, jord, sesong) | delvis | ✅ | ✅ (Gemini) | ✅ **regelbasert algoritme** + AI-forslag |
| Læring («var jorden tørr?») | ❌ | 🟡 | ❌ | ✅ |
| Angre, utsett og hopp over, også i bulk | delvis | delvis | ✅ | ✅ |
| Plantegjenkjenning | ❌ | ✅ | ✅ (Gemini) | ✅ Pl@ntNet (gratis) + AI som reserve |
| Diagnose | ❌ | ✅ | ✅ (bedre) | ✅ behold v1-modellen |
| Lysmåler | ❌ | ✅ | ❌ (manuell lux) | ✅ kamera med grove kategorier |
| Værvarsler (frost, regn, hete) | ❌ | ✅ | delvis (bare visning) | ✅ som push |
| Deling med familie | ❌ | ✅ | ❌ | Valgfritt: enkle brukere eller roller |
| Ferie-modus | ❌ | ❌ | ✅ | ✅ |
| Gjødselregister, vannkanne, potter | ❌ | ❌ | ✅ | ✅ |
| Samle oppgaver | ❌ | ❌ | ✅ | ✅ |
| Utendørs og grønnsaker | delvis | delvis | ✅ | ✅ |
| Plantedatabase å bla i | ✅ | ✅ | ❌ | ✅ egen kuratert tabell (100–200 arter) |
| Ønskeliste og «Graveyard» | ✅ | ✅ | arkiv | ✅ (arkiv = graveyard) |

---

## 10. Anbefalt teknologi for v2

### 10.1 Stakk 💡
**Vite + React (SPA, PWA) · Hono på Node · MySQL (Drizzle) · `web-push`**, i én prosess. *(Forskningen anbefalte SQLite. Du har valgt MySQL fordi den allerede finnes på serveren. Drizzle støtter begge, og det endrer ellers ingenting.)*
- **Hvorfor:** En app for én husstand trenger verken serverrendering eller SEO. Uten SSR og hydrering slipper du et helt lag med kompleksitet. App-skallet ligger i service worker-cachen og åpner på millisekunder. Du gjenbruker kunnskapen fra React, zustand og shadcn.
- **En database** (MySQL) i stedet for JSON-filer gir oppdatering av enkeltrader i stedet for å skrive hele filer, og trygg samtidighet.
- **Alternativer:** SvelteKit (raskest på mobil, men et nytt rammeverk), eller Next.js gjort riktig (mulig, men det er der problemene oppsto). PocketBase frarådes nå. Ifølge én arbeider ble GitHub-repoet arkivert 26.10.2026. Det har jeg ikke sjekket selv. ❓

### 10.2 Push-varsler på Android ✅
- Standard **Web Push**: service worker, Push API og VAPID-nøkler, med biblioteket `web-push` på serveren. Fungerer i Chrome på Android når appen er **installert som PWA**. Installerte PWA-er er også unntatt fra Chromes automatiske fjerning av varseltillatelser.
- **Krever HTTPS med gyldig sertifikat.** Serveren din har allerede et domene, så Tailscale trengs ikke. Det holder at domenet har HTTPS (f.eks. Let's Encrypt i reverse proxyen). Lokalt regnes `localhost` som sikker, så push kan testes i nettleseren på PC-en. På mobilen må det testes mot domenet.
- **Serveren planlegger påminnelsene.** En tikker sjekker databasen hvert minutt og sender **én samlet push per dag** («3 planter trenger vann»), med knappene **«Vannet ✓»** og **«Utsett»** i selve varselet. Planlagte varsler lokalt i nettleseren finnes ikke, fordi Chrome aldri lanserte den funksjonen.
- Varseltekster med plantenavn, ikke «Your plant is waiting».
- Reserveløsning: ntfy (selvhostet), men da kommer varselet fra en egen app.

### 10.3 Plantedata
| Behov | Kilde | Pris |
|---|---|---|
| Gjenkjenning | **Pl@ntNet API** | Gratis, 500 per dag |
| Norske navn og taksonomi | Artsdatabanken, GBIF, Wikidata | Gratis |
| Bilde og beskrivelse | Wikipedia/Wikimedia | Gratis (CC BY-SA) |
| **Pleiebehov** (vann, lys, fuktighet, giftighet) | **Finnes ikke åpent og komplett.** Lag en egen tabell med 100–200 vanlige arter, fylt med AI og kontrollert mot ASPCA for giftighet. Perenual (100 gratis per dag, art-ID 1–3000) kan brukes som kryssjekk. | Gratis |
| Nedlagt eller ubrukelig | OpenFarm (nedlagt 2025), iNaturalist-gjenkjenning (ikke offentlig), Trefle (svak på husplanter) | |

### 10.4 Lysmåler
Lyssensor-API-et i nettleseren er fortsatt eksperimentelt og bak et flagg i Chrome. Bruk **kameraet** (`getUserMedia`) og vis **fire kategorier** (mørkt, skygge, indirekte, sol), ikke lux-tall. Selv dedikerte lux-apper bommer med 30–100 %. Lagre målingen per sone, slik v1 allerede gjør.

### 10.5 Diagnose
Behold v1-tilnærmingen: LLM med bilde og plantens historikk. Det er bedre enn Dr. Planta fordi modellen kjenner planten. Gemini fungerer allerede, og Claude Haiku 5.5 eller Sonnet 5.5 koster ca. $0,0006–0,012 per diagnose. Kindwise plant.health (ca. €0,05 per kall) er et alternativ for en «andre mening». Skaler ned bildet til ca. 1 500 px før sending. **Alle AI-kall går fra serveren, bak innlogging.**

---

## 11. Forslag til rekkefølge for v2 💡

1. **Fundament:** MySQL-skjema der pleieplan og logg holdes adskilt (v1 blandet dem). **Google-innlogging**, og alle data knyttes til en bruker-ID. Bilder får miniatyrer ved opplasting. Deploy via GitHub Actions til domenet ditt.
2. **Kjernen:** planter, rom og soner, potter, «I dag» og «Kommende», avkrysning, utsett, hopp over og angre, med **optimistisk UI** (svarer umiddelbart).
3. **Push:** PWA-installasjon, daglig samlevarsel med handlingsknapper.
4. **Smart plan:** regelbasert algoritme (avsnitt 4.4) med «Var jorden tørr?»-læring og forklaring av intervallet.
5. **Flytt over v1-differensiatorene:** gjødselregister, vannkanne, ferie, samle oppgaver, journal, utendørs.
6. **AI og ekstra:** gjenkjenning (Pl@ntNet), diagnose, lysmåler, værvarsler som push, «Hvor kan den stå?».
7. **Migrering:** et importskript som leser v1-data (`plants.json`, `tasks.json`, `settings.json` og `images/`) og skriver dem til MySQL på din bruker. **Bruk live-data fra serveren** (`/var/www/planteapp/data/`), ikke de lokale dev-dataene. Skriptet kan lages tidlig, så den nye appen testes med ekte data.

---

## 12. Usikkerheter og hull

- Plantas faktiske formler og terskler er ukjente. Alle tall i forslagene er egne.
- Det er uklart om det finnes en liten gratiskvote for gjenkjenning, og hvilken NOK-pris som er standard.
- Skjermbildene dekker ikke plantedetalj, «legg til plante», innstillinger eller betalingsmuren. Prosenttallet på plantekortene er trolig hvor komplett profilen er, men det er ikke bekreftet.
- Reddit blokkerte direkte oppslag, så Reddit-sitatene er hentet via et arkiv.
- Arkiveringen av PocketBase, statusen til lyssensor-API-et i Chrome og Perenual-vilkårene er ikke sjekket i primærkilde.

---

## 13. Valgene dine (2026-10-28)

| Tema | Valg | Konsekvens |
|---|---|---|
| Fikse v1 nå? | Nei, ikke ennå | Rapporten står uendret, ingen endringer i v1 |
| Brukere | Bare deg, men med **Google-innlogging** | Én bruker i praksis, men alle tabeller får `user_id`. Bruk Google OAuth (f.eks. Better Auth eller Arctic) og sesjonscookie. API-et og AI-kallene ligger bak innlogging, noe som også tetter sikkerhetshullet fra v1. |
| Database | **MySQL** (finnes allerede på serveren) | Drizzle med `mysql2`. Lokal utvikling mot MySQL i WSL eller Docker. |
| Hosting | Eget domene, utvikling lokalt, **deploy via GitHub Actions ved push** | Ingen Tailscale. Gjenbruk mønsteret fra v1 (`deploy.yml`: scp, pm2, helsesjekk og rollback). Domenet må ha HTTPS for push. |
| AI | **Gemini** (gratis) | Proxy-mønsteret fra v1 og de norske promptene kan gjenbrukes. Valideres mot skjema (zod). Pl@ntNet kan fortsatt brukes til gjenkjenning hvis Gemini bommer. |
| Frontend | **Vite + React** | Som anbefalt i 10.1 |
| Data fra v1 | **Importer live-data fra serveren** | Last ned `/var/www/planteapp/data/` (plants.json, tasks.json, settings.json og images/). **Ikke bruk** `/_server_/planteapp/data`, som er dev-data. |
