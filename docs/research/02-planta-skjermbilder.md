# Planta – analyse av skjermbilder

Kilde: 9 skjermbilder i `planta-app/`, tatt 2026-10-09 kl. 10:11–10:13 på Android (EXIF: `CPH2581`, OnePlus). Oppløsning 1080 × 2376 px. Appen er satt til norsk språk, men noen strenger er fortsatt engelske ("Today", tekst i illustrasjoner).

Filnavnene forkortes nedenfor til tidsstempelet, f.eks. `10-11-51` = `Screenshot_2026-10-09-10-11-51-10_e19de05a6229b0d45bc1804a4f7c2a4d.jpg`.

## Duplikat

`10-13-05` (`…10-13-05-93…jpg`) og `10-13-06` (`…10-13-06-01…jpg`) viser nøyaktig samme bilde. Filene er like store (401 456 byte), og bare de første ~240 bytene skiller seg, altså EXIF-metadata (tidsstempel 10:13:05 og 10:13:06 og en unik bilde-ID). Selve bildedataene er identiske. De beskrives derfor sammen nedenfor.

## Oversikt

| Fil | Skjerm | Fane i bunnmenyen |
|---|---|---|
| `10-11-51` | Hjem, toppen ("God morgen") | Hjem |
| `10-11-59` | Hjem, rullet ned (oppgaveliste per rom) | Hjem |
| `10-12-07` | Bunnark "Handlinger" over oppgavelisten | (Hjem, bunnmeny skjult) |
| `10-12-27` | Mine planter, fanen "Plasser" | Planter |
| `10-12-34` | Mine planter, fanen "Planter" | Planter |
| `10-12-40` | Mine planter, fanen "Bilder" | Planter |
| `10-13-03` | Dr Planta, fanen "Dr Planta" | Dr Planta (stetoskop) |
| `10-13-05` / `10-13-06` | Dr Planta, fanen "Utforsk" | Dr Planta (stetoskop) |

---

## 1. `10-11-51`: Hjem (toppen)

**Skjerm:** startsiden, første fane i bunnmenyen (hus-ikonet er aktivt).

**UI-elementer, ovenfra og ned:**
- Statuslinje: 10:11, 73 % batteri.
- Øverst til høyre: søkeikon (forstørrelsesglass) og en fylt bjelle (varsler).
- Stor overskrift: **"God morgen"**.
- Brødtekst: "Morgenen er en fin tid for å ta vare på plantene dine. Du har for øyeblikket 38 oppgaver å fullføre".
- Lysegrønt banner med avrundede hjørner som går ut av høyre skjermkant: mørkegrønn sirkel med hvit hake + **"Dagens oppgaver:"** (fet) "19 vanning, 19 statusop…" (teksten er kuttet av skjermkanten). Det ser ut til å være en horisontal rullende stripe (marquee).
- **Premiumbanner** med gulllgradient: "**Planta Premium**" / "Oppgrader til premium for å låse opp alle oppgaver". Stor stilisert "P"-logo til høyre.
- Segmentkontroll (pille): **"I dag"** (aktiv, mørkegrønn fyll, lys tekst) | **"Kommende"**.
- Hvitt kort for rommet **"Balkong"** med pil (→) til høyre for overskriften.
  - Rad: rundt plantebilde (gule blomster) med rosa merke **"3m sent"** over nedre del av bildet, navn "Coreopsis grandiflora", oppgavetype "Vann" (grå), bjelle med "z" (slumre) og en tom sirkel (avkrysning).
  - Neste rad har begynt: "Coreopsis …" (kuttet).
- Flytende knapper nede til høyre: liten lys rund knapp med sorteringsikon (tre linjer med avtagende lengde) og stor mørkegrønn FAB med "+".
- Bunnmeny (lysegrønn): Hjem (aktiv, lys pilleformet bakgrunn), Planter (bladikon), Dr Planta (stetoskop), Premium ("P").

**Funksjoner:** oppgaveoversikt for i dag og kommende, oppgaveteller, søk, varsler, slumring, avkrysning, sortering/filtrering, legge til (+).

**Premium:** banneret sier at premium trengs "for å låse opp alle oppgaver". Det antyder at noen oppgavetyper er låst i gratisversjonen. Hvilke oppgaver som er låst, vises ikke.

**Data:** oppgavetype (Vann, Statusoppdatering), hvor forsinket en oppgave er ("3m sent", trolig 3 måneder), rom/plassering (Balkong), plantenavn og bilde.

## 2. `10-11-59`: Hjem, rullet ned

**Skjerm:** samme hjemskjerm, rullet ned. Overskriften har kollapset til en sentrert topplinje med teksten **"Today"** (engelsk, ikke oversatt), skilt med en tynn linje.

**UI-elementer:**
- Kortet **"Balkong"** →
  - "Coreopsis grandiflora" / "Vann" / "3m sent" / slumrebjelle / tom avkrysningssirkel.
  - "Coreopsis grandiflora" / "Statusoppdatering" (brytes som "Statusoppdateri-ng") / "3m sent" / slumrebjelle / **pil (→)** i stedet for sirkel. Denne oppgaven åpner altså en egen flyt i stedet for å bli krysset av direkte.
  - Pilleknapp (lysegrønn): **"Håndtere alle oppgaver"**.
  - Hjelpetekst (grå, sentrert): "Fullfør oppgavene ovenfor, eller trykk for å se instruksjonene".
- Kortet **"Kontor"** →
  - "Porselensblomst" / "Vann" / "3m sent" / slumrebjelle / sirkel.
  - "Elefantøre" (delvis synlig).
- Sorteringsknapp og FAB "+" som før, bunnmeny med Hjem aktiv.

**Funksjoner:** oppgaver gruppert per rom, bulkhåndtering per rom, instruksjoner per oppgave (trykk på raden), statusoppdatering som egen oppgavetype.

**Data:** rom (Balkong, Kontor), plantenavn med både latinsk navn (Coreopsis grandiflora) og norsk trivialnavn (Porselensblomst, Elefantøre).

## 3. `10-12-07`: Bunnark "Handlinger"

**Skjerm:** modalt bunnark som åpnes fra "Håndtere alle oppgaver" (antatt ut fra rekkefølgen: kortet "Balkong" ligger bak). Bakgrunnen er dimmet/bleket, og bunnmenyen er skjult.

**UI-elementer:**
- Ark med store avrundede toppkjørner og lysegrønn bakgrunn.
- Overskrift: **"Handlinger"**.
- Tre rader, hver med et rundt lysegrønt ikon og tekst:
  - ✓ **"Utfør alle"**
  - slumrebjelle (z) **"Slumre alle"**
  - ✕ **"Hopp over alle"**
- Bred mørkegrønn pilleknapp i full bredde: **"Lukk"** (lysegrønn/gul tekst).

**Funksjoner:** bulkhandlinger på oppgaver: fullføre, slumre (utsette) og hoppe over.

## 4. `10-12-27`: Mine planter, fanen "Plasser"

**Skjerm:** andre fane i bunnmenyen (bladikonet er aktivt).

**UI-elementer:**
- Øverst til høyre: søk og tannhjul (innstillinger).
- Stor rund avatar-plassholder (personsilhuett) til venstre.
- Overskrift **"Mine planter"**, undertekst "**19 Planter · 3 Plasser**".
- Segmentkontroll med tre valg: **"Plasser"** (aktiv) | "Planter" | "Bilder".
- Kort for plassering: mosaikk med ett stort bilde til venstre (gule blomster), to små felt i midten (lys grønn og mørk grønn ensfarget fyll) og et høyt felt til høyre (olivenbrun ensfarget fyll). Ensfargede felt ser ut som plassholdere når det er få planter/bilder. Store avrundede ytterhjørner.
  - Under: **"Balkong"** (fet) / "1 plante", og rosa pille **"2 oppgaver"** til høyre.
- Neste plassering har begynt: mosaikk med coleus, en plante med mørke blader med prikker, osv. (navnet er ikke synlig).
- Sorteringsknapp og FAB "+", bunnmeny.

**Funksjoner:** gruppering av planter etter plassering/rom, antall planter per rom, antall åpne oppgaver per rom, profil/avatar, innstillinger, søk.

**Data:** plassering (navn), antall planter, oppgaveantall, bilder.

## 5. `10-12-34`: Mine planter, fanen "Planter"

**UI-elementer:**
- Samme toppseksjon (avatar, "Mine planter", "19 Planter · 3 Plasser").
- Segmentkontroll: "Plasser" | **"Planter"** (aktiv) | "Bilder".
- Søkefelt (pille, lysegrønn): søkeikon + "Søk i plantene dine".
- **Premiumbanner** (gull): "**Planta Premium**" / "Oppgrader for å identifisere planter uten begrensning." + P-logo.
- Planteliste:
  - Rundt bilde | **"Coleus 'Ruby Road'"** / "Stue" (grå) / tre chips: rosa chip med potte-/plante-ikon, rosa chip med vannkanne-ikon, grå chip med "i"-ikon og **"70%"**.
  - Rundt bilde | **"Coleus 'China Rose'"** / "Kontor" / samme tre chips med **"64%"**.
- Sorteringsknapp, FAB, bunnmeny.

**Funksjoner:** liste over alle planter, søk, statusindikatorer per plante. De rosa chipene (potte og vannkanne) ser ut til å varsle om behov eller forfalte oppgaver (ompotting/stell og vanning). Prosenttallet med "i"-ikon er uklart ut fra bildet. Det kan være en slags helse- eller kompletthetsscore, men det vises ikke hva det betyr.

**Premium:** plantegjenkjenning (identifisering) er begrenset i gratisversjonen ("uten begrensning" krever premium).

**Data:** sortnavn med kultivar i anførselstegn ('Ruby Road', 'China Rose'), rom (Stue, Kontor), prosentverdi og status for oppgavetyper.

**Observasjon:** tre rom er nevnt totalt: Balkong, Kontor og Stue, som stemmer med "3 Plasser".

## 6. `10-12-40`: Mine planter, fanen "Bilder"

**UI-elementer:**
- Samme topp, segmentkontroll med **"Bilder"** aktiv.
- Liten pille høyrejustert: **"24 bilder"**.
- Bildegalleri: to kolonner med høye kort med avrundede hjørner, deretter et bredt kort i full bredde (variert/masonry-lignende layout).
  - Hvert bilde har en rund, halvgjennomsiktig mørk knapp med kameraikon øverst til høyre.
  - Dato i hvit tekst nederst på bildet: **"11 april 2026"** (på begge de to første).
  - Tredje bilde (full bredde) viser en plante med lilla/grønne stripete blader.
- FAB "+" (ingen sorteringsknapp her), bunnmeny.

**Funksjoner:** fotologg/tidslinje for planter, datostempel per bilde. Kameraknappen på hvert bilde antyder at man kan ta et nytt bilde av samme plante.

**Data:** bilder med dato knyttet til planter, totalt antall bilder.

## 7. `10-13-03`: Dr Planta, fanen "Dr Planta"

**Skjerm:** tredje fane i bunnmenyen (stetoskopet er aktivt). Ingen topptittel, bare en segmentkontroll.

**UI-elementer:**
- Segmentkontroll: **"Dr Planta"** (aktiv) | "Utforsk".
- Stort illustrasjonsbilde med avrundede hjørner: en hånd som holder en telefon med Planta-appen (engelsk UI: "My plants", "Places / Plants / Pictures / Search", "Add a plant") og hvite "chips" med hake: **"Lack of light"**, **"Dry soil"**, **"Thrips"**. Skannerhjørner (søkeramme) øverst til venstre.
- Bred mørkegrønn primærknapp: skanneikon (plante i søkeramme) + **"Auto diagnose"**.
- Lysegrønt kort: "Planta pleieteam" / **"Få hjelp av en planteekspert"** (stor fet tekst), med fire portrettbilder av personer i avrundede/pilleformede rammer (det fjerde er delvis kuttet).
- Bunnmeny.

**Funksjoner:** automatisk diagnose ved hjelp av kamera/bilde (skanneikonet), og kontakt med menneskelige planteeksperter. Eksempler på diagnoser: lite lys, tørr jord, trips.

**Premium:** ingen hengelås eller premiummerke er synlig på denne skjermen. Om Auto diagnose eller eksperthjelp krever premium, går ikke fram av bildet.

## 8. `10-13-05` og `10-13-06`: Dr Planta, fanen "Utforsk" (identiske)

**UI-elementer:**
- Segmentkontroll: "Dr Planta" | **"Utforsk"** (aktiv).
- Lysegrønt infokort (asymmetrisk avrunding: øverste venstre og nederste høyre hjørne er avrundet): "Utforsk potensielle problemer basert på plantene du har lagt til".
- Seksjon: **"Bla gjennom vanlige problemer"** / "Velg den delen som virker mest berørt".
  - Tre store runde lysegrønne knapper med mørkegrønne ikoner og etiketter: **"Skadedyr"** (insekt), **"Blader"** (blad), **"Stilker"** (stilk/gren).
- Seksjon: **"Utforsk skadedyr og sykdommer"** + lenke **"Se alle"** til høyre / undertekst "Typiske problemer for mange anlegg" (merk: "anlegg" ser ut som en feiloversettelse av "plants").
  - Horisontal karusell med bildekort (bladnærbilder), der kort nr. 2 er kuttet av høyre kant. Det antyder sideveis sveip.
- Bunnmeny.

**Funksjoner:** kunnskapsbase for problemer, navigasjon etter berørt plantedel, og en katalog over skadedyr og sykdommer som er tilpasset brukerens planter.

**Premium:** ingen låsmarkering er synlig.

---

## Samlet navigasjonsstruktur (utledet)

```
Bunnmeny (4 faner)
├── Hjem (hus)
│   ├── Topp: søk, varsler (bjelle)
│   ├── Hilsen + oppgaveteller + "Dagens oppgaver"-stripe
│   ├── Premiumbanner → (antatt paywall)
│   ├── Segment: I dag | Kommende
│   ├── Rom-kort (Balkong, Kontor, …) → (pil: romdetalj, ikke vist)
│   │   ├── Oppgaverad → (trykk: instruksjoner, ikke vist)
│   │   ├── Statusoppdatering → (egen flyt, ikke vist)
│   │   └── "Håndtere alle oppgaver" → bunnark "Handlinger"
│   │         (Utfør alle / Slumre alle / Hopp over alle / Lukk)
│   ├── Sorteringsknapp (ikke åpnet)
│   └── FAB + (ikke åpnet)
├── Planter (blad) – "Mine planter"
│   ├── Topp: søk, innstillinger (tannhjul), avatar
│   ├── Segment: Plasser | Planter | Bilder
│   │   ├── Plasser: mosaikk-kort per rom (antall planter, oppgaver)
│   │   ├── Planter: søkefelt, premiumbanner, planteliste med status-chips
│   │   └── Bilder: galleri med dato og kamera-knapp
│   └── Sortering + FAB +
├── Dr Planta (stetoskop)
│   ├── Segment: Dr Planta | Utforsk
│   │   ├── Dr Planta: Auto diagnose, Planta pleieteam (ekspert)
│   │   └── Utforsk: problemer etter plantedel (Skadedyr/Blader/Stilker),
│   │       karusell "Utforsk skadedyr og sykdommer" + "Se alle"
└── Premium ("P") (ikke åpnet i noen skjermbilder)
```

Mønster: hver hovedfane bruker en **pilleformet segmentkontroll** som undernavigasjon. Det er ingen topp-app-bar med tittel, bortsett fra den kollapsede "Today"-linjen ved rulling.

## Funksjoner observert

| Funksjon | Hvor | Premium/låst? |
|---|---|---|
| Daglige oppgaver gruppert per rom | `10-11-51`, `10-11-59` | Delvis: "Oppgrader … for å låse opp alle oppgaver" |
| Kommende oppgaver (fane) | `10-11-51` | Ukjent |
| Oppgavetyper: Vann, Statusoppdatering | `10-11-59` | Ukjent (andre typer kan være låst) |
| Forsinkelsesmerke ("3m sent") | `10-11-51`, `10-11-59` | Nei |
| Avkrysning av oppgave (sirkel) | `10-11-59` | Nei |
| Slumre enkeltoppgave (bjelle-z) | `10-11-59` | Nei |
| Bulk: Utfør/Slumre/Hopp over alle | `10-12-07` | Nei |
| Oppgaveinstruksjoner | `10-11-59` (hjelpetekst) | Ukjent |
| Varsler (bjelle) | `10-11-51` | Ukjent |
| Søk (globalt og i planter) | `10-11-51`, `10-12-27`, `10-12-34` | Nei |
| Sortering/filtrering | `10-11-51`, `10-12-27`, `10-12-34` | Ukjent |
| Legg til (FAB +) | alle Hjem/Planter-skjermer | Ukjent |
| Plasseringer/rom med oversikt | `10-12-27` | Nei |
| Planteliste med status-chips og % | `10-12-34` | Nei |
| Plantegjenkjenning (identifisering) | `10-12-34` (banner) | **Ja, begrenset uten premium** |
| Bildegalleri/fotologg med dato | `10-12-40` | Nei |
| Profil/avatar, innstillinger | `10-12-27` | Nei |
| Auto diagnose (kamera) | `10-13-03` | Ikke markert |
| Eksperthjelp (Planta pleieteam) | `10-13-03` | Ikke markert |
| Problemleksikon (skadedyr/blader/stilker) | `10-13-05` | Ikke markert |
| Premium-fane ("P") | bunnmeny | Er selve premiumsalget |

Eksplisitt premiumlåst ut fra bildene: **(1) alle oppgaver** (noen oppgaver er låst) og **(2) ubegrenset plantegjenkjenning**. Ingen hengelåsikoner er synlige noe sted. Premium kommuniseres bare via gullbannere og P-fanen.

## Datafelter for en plante (synlige)

- Navn: latinsk/sortnavn ("Coreopsis grandiflora", "Coleus 'Ruby Road'") eller norsk trivialnavn ("Porselensblomst", "Elefantøre"). Kultivar står i enkle anførselstegn.
- Plassering/rom: Balkong, Kontor, Stue.
- Bilde(r) med dato (fotologg).
- Oppgaver knyttet til planten: type (Vann, Statusoppdatering), forfall/forsinkelse ("3m sent"), slumrestatus.
- Statusindikatorer (chips med potte- og vannkanne-ikon, rosa = trenger oppmerksomhet).
- En prosentverdi (70 %, 64 %) med info-ikon, med ukjent betydning.

Ikke synlig, men ofte i slike apper: lysforhold, pottestørrelse, jordtype, pleieintervaller. Dette vises **ikke** i noen av skjermbildene.

Data for en plassering: navn, antall planter, antall åpne oppgaver, bildecollage.

## Designinntrykk

**Fargepalett** (anslått visuelt, ca.-verdier):

| Rolle | Ca. hex | Bruk |
|---|---|---|
| Bakgrunn | `#E6ECDD` | Lys salvie-/mintgrå hovedbakgrunn |
| Primær mørkegrønn | `#21452A` | Overskrifter, aktiv segment-pille, FAB, primærknapper, ikoner |
| Lysegrønn flate | `#D6E0C6` | Segmentkontroll-bakgrunn, søkefelt, runde ikonknapper, sekundærknapper |
| Lime/lysgrønn accent | `#C4DFA8` | Bunnmeny, "Dagens oppgaver"-stripe, infokort |
| Kort | `#FFFFFF` | Romkort på Hjem |
| Sekundærtekst | `#8A9A86` | Oppgavetype ("Vann"), undertekster |
| Varsel-rosa (bakgrunn) | `#F8D7DA` | "3m sent", "2 oppgaver", status-chips |
| Varsel-rødbrun (tekst/ikon) | `#8B1E2B` | Tekst og ikoner i rosa chips |
| Gull (premium) | gradient ca. `#C9B26A` → `#E8D57E` → `#C2AC62` | Premiumbannere |
| Tekst på mørk knapp | `#D8F0A8` (lys lime) | "Lukk", aktiv segmenttekst |

**Typografi:** en geometrisk/grotesk sans-serif med litt karakter (minner om "Söhne"/"GT"-familien eller lignende). Store, fete overskrifter ("God morgen", "Mine planter", ca. 32–36 pt), mellomstore titler i medium vekt og regular brødtekst. Mørkegrønn tekst i stedet for svart.

**Former og komponenter:**
- Gjennomgående **pilleform** og store radier: segmentkontroller, knapper, søkefelt, chips og bunnmenyens aktive indikator. Kort har ca. 28–32 dp radius.
- **Segmentkontroll** som undernavigasjon (2–3 valg), med aktiv = mørkegrønn fylt pille.
- **Runde plantebilder** (avatar ca. 56–64 dp) med statusmerke ("3m sent") overlappende nederst.
- **Listerad:** bilde | navn + undertekst | handlingsikoner til høyre (slumre + avkrysningssirkel/pil).
- **Bunnark** med store rundede toppkjørner, ikonrader og full bredde primærknapp.
- **FAB** (mørkegrønn, "+") med en mindre sekundær FAB over for sortering.
- **Bunnmeny** med 4 ikoner uten etiketter. Aktiv fane markeres med lys pille-bakgrunn bak ikonet (Material 3-stil).
- **Mosaikk-/collagekort** for rom og et galleri med variert kortbredde for bilder.
- **Horisontal karusell** med bildekort som "kikker inn" fra høyre kant.
- Asymmetrisk avrundede infokort (bare enkelte hjørner er avrundet).
- Gullgradient-banner med logo som tydelig skiller premium fra resten av den grønne paletten.

**Spacing:** sjenerøs. Sidemarg ca. 16–20 dp, god luft mellom seksjoner (ca. 24–32 dp) og store berøringsflater (ikonknapper ca. 48–56 dp, store kategoriknapper ca. 100+ dp). Flatt design med lite skygge; FAB-ene har svak skygge.

**Generelt inntrykk:** rolig, naturlig og monokromatisk grønt, der rosa/rød bare brukes til varsler og gull bare til premium. Teksten er vennlig og personlig ("God morgen", "Morgenen er en fin tid …").

**Oversettelsesfeil observert:** "Today" er ikke oversatt (`10-11-59`), ordbrytingen "Statusoppdateri-ng" (`10-11-59`), og "Typiske problemer for mange anlegg" (`10-13-05`).

## Hull: hva skjermbildene ikke dekker

- **Plantedetaljside** (ingen skjermbilder av en enkelt plante: pleieinstruksjoner, intervaller, lys, potte, jord, historikk).
- **Legge til plante** (FAB +): flyt, søk i plantedatabase, identifisering med kamera.
- **Romdetalj** (pil → på romkort) og opprettelse/redigering av rom.
- **Oppgaveinstruksjoner** og **Statusoppdatering**-flyten.
- Fanen **"Kommende"** på Hjem.
- **Sortering/filter**-menyen.
- **Varsler** (bjelle) og **innstillinger** (tannhjul).
- **Premium-fanen ("P")** og selve paywallen/prisene.
- **Auto diagnose**-flyten, ekspert-chat og detaljsider for skadedyr/sykdommer ("Se alle", kategoriene).
- Innhold i en enkelt bildevisning og hva kameraknappen på bildene gjør.
- Betydningen av prosentverdien (70 %/64 %) og de rosa chip-ikonene.
- Onboarding, innlogging/konto, mørk modus, tomtilstander og hvilke oppgavetyper som finnes utover Vann og Statusoppdatering (f.eks. gjødsling, ompotting, som ikke er synlige).
