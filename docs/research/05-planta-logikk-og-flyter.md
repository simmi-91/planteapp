# Planta – logikk og brukerflyter under panseret

Research utført 2026-10-28. Mål: forstå *hvordan* Planta (Planta AB, Sverige) tenker og flyter, slik at logikken kan gjenskapes i egen app. Dokumentet går i dybden på flyt og regler. Den brede funksjonslisten ligger i et eget dokument, og skjermbildeanalysen ligger i `02-planta-skjermbilder.md`.

## Merking av påstander

| Merke | Betydning |
|---|---|
| **[BEKREFTET]** | Står i Plantas egne kilder: help center (support.getplanta.com), getplanta.com, butikkbeskrivelser, utviklersvar eller pressemeldinger. |
| **[SANNSYNLIG]** | Kommer fra tredjepart: UI-gjennomganger (screensdesign.com), anmeldelser, brukeromtaler eller egne skjermbilder (`02-planta-skjermbilder.md`). Kan være utdatert eller gjelde én versjon. |
| **[FORSLAG]** | *Forslag, ikke bekreftet Planta-logikk.* Min anbefaling for å gjenskape lignende oppførsel der Planta ikke har publisert detaljer. |

**Viktig:** Planta har aldri publisert formler, vekter eller terskler. Offisielt står det bare at planen kommer fra "a set of designated algorithms" med "over 30 parameters", og etter Quick Add-lanseringen (april 2026) "more than 100 variables". Alle tall i forslagene er mine egne.

---

## 0. Bakgrunn i korte trekk

- Grunnlagt i Sverige i 2017 av Tove Westlund og Martin Wählby (de grunnla også Lifesum), og lansert i 2018. Selskapet har vært bootstrappet uten eksterne investorer. **[BEKREFTET]** ([PRWeb](https://www.prweb.com/releases/planta-the-plant-app-reaches-6-million-users-and-launches-new-discover-feature-862944738.html))
- Daglig leder i 2026 er Jesper Svenson. Selskapet oppgir mer enn 40 millioner planter i appen og 10 millioner brukere. **[BEKREFTET]** ([Garden Media Group, 2026-04-01](https://gardenmediagroup.com/client-news/planta-launches-unparalleled-quick-add-tool-that-identifies-complete-growing-environment/), [Google Play](https://play.google.com/store/apps/details?id=com.stromming.planta))
- **Gratis versus Premium:** Gratisversjonen har vanningsplan og vanningspåminnelser. Premium legger til gjødsling, ompotting, tåkesprøyting og rengjøring som oppgaver, og i tillegg Dr. Planta, lysmåler, identifisering, værvarsler og anbefalinger. **[BEKREFTET]** ([PRWeb](https://www.prweb.com/releases/planta-the-plant-app-reaches-6-million-users-and-launches-new-discover-feature-862944738.html), [App Store JP-beskrivelse](https://apps.apple.com/jp/app/id1410126781)). Egne skjermbilder viser et banner med teksten "Oppgrader til premium for å låse opp alle oppgaver". **[SANNSYNLIG]**

---

## 1. Brukerflyt steg for steg

### 1.1 Førstegangsoppstart og onboarding

Rekkefølgen under er hentet fra en UI-gjennomgang av iOS-appen ([screensdesign.com](https://screensdesign.com/apps/planta-plant-garden-care/)) og en blogg fra 2023 ([stef-nia.me](https://journal.stef-nia.me/blog/2023/planta-care-for-your-plants/)). **[SANNSYNLIG]**

1. **Velkomst:** bilde, utmerkelser og knappen "Get Started".
2. **Hvor er plantene?** Flervalg mellom tre alternativer, trolig innendørs, utendørs og balkong/hage.
3. **Mål og interesser:** flervalg med mulighet for "Skip".
4. **Antall planter:** seks kort, fra "None" til "Jungle owner".
5. **Interessenivå/innsats ("levels of commitment"):** tre kort, lav/middels/høy.
6. **Ferdighetsnivå:** fem kort, fra "Hopeless" til erfaren ("Collector"/"Jungle owner").
7. **Forklaring før stedstilgang:** fire fordeler. Stedet brukes til lokalt vær.
8. **Forklaring før varsler:** eksempler på push-varsler.
9. Systemdialog for varsler, deretter systemdialog for sporing (iOS ATT).
10. **Registrering:** Apple, Google eller e-post.
11. **Sosialt bevis** ("10 millioner brukere") og lasteskjerm.
12. **Betalingsmur** med "save 70 %" på årsabonnement. Lukker man den, kommer et tilbud om én ukes gratis prøveperiode. Takker man nei, får man en kort spørreundersøkelse om hvorfor ("Too expensive" osv.).
13. Til slutt "Add your first plant".

**Hva svarene brukes til:** Ferdighets- og innsatsnivået brukes til å anbefale planter som passer brukeren og brukerens rom ("Personalized recommendations ... based on your gardening skill and how much effort you want to put in"). **[BEKREFTET]** ([App Store JP](https://apps.apple.com/jp/app/id1410126781)). Uten stedstilgang faller appen tilbake til en standard for landet, og da kommer det ingen værvarsler. **[BEKREFTET]** ([support](https://support.getplanta.com/location-data-is-needed-for-weather-information-to-work/))

> **[FORSLAG]** Lagre `skillLevel` (1–5) og `effortLevel` (1–3) på brukeren. Bruk dem til (a) å filtrere og rangere anbefalte arter etter `difficulty` og (b) å velge standard for valgfrie oppgaver. Ved lav innsats kan for eksempel tåkesprøyting og rengjøring være av, og gjødsling kan settes til langtidsvirkende pinner.

### 1.2 Legge til en plante: inngang

- **Søk** i databasen, **kameraskanning** (identifisering) eller en liste med "trending plants". **[SANNSYNLIG]** ([screensdesign](https://screensdesign.com/apps/planta-plant-garden-care/))
- Etter at arten er valgt, vises en artsprofil med kort om pleiebehovene og knappen "Add plant". **[SANNSYNLIG]**
- **Quick Add** (april 2026, iOS) gjenkjenner art, lysforhold, pottetype, drenering, jord og helsetilstand fra én skanning, slik at man slipper å svare på spørsmålene manuelt. **[BEKREFTET]** ([Garden Media Group](https://gardenmediagroup.com/client-news/planta-launches-unparalleled-quick-add-tool-that-identifies-complete-growing-environment/))
- **Meta AI-briller:** planter kan legges til ved å se på dem (v3.109.0). **[BEKREFTET]** ([App Store](https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781))
- Feil art kan rettes i etterkant under plantens innstillinger, seksjonen "Plant", valget "Plant type". **[BEKREFTET]** ([support](https://support.getplanta.com/how-do-i-change-the-type-of-one-of-my-plants/))
- Mangler arten, kan man foreslå den via "find plant" eller hjelpeartikkelen om å be om nye planter. **[BEKREFTET]** ([support](https://support.getplanta.com/how-do-i-request-a-plant-to-be-added-to-the-database/), utviklersvar på [App Store](https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781?see-all=reviews))

### 1.3 Spørsmålene når en plante legges til

Rekkefølge og standardverdier er hentet fra [screensdesign](https://screensdesign.com/apps/planta-plant-garden-care/) **[SANNSYNLIG]**. Selve parameterne er bekreftet i Plantas egne artikler ([support: About Planta's watering schedule](https://support.getplanta.com/about-plantas-watering-schedule/), [getplanta.com: How does Planta know…](https://getplanta.com/article/how-does-planta-know-when-my-plant-needs-water), [What's new v2.2 og v2.6.4](https://support.getplanta.com/whats-new-in-this-version/)).

| # | Spørsmål | Svarform (sannsynlig) | Effekt på planen (bekreftet retning) |
|---|---|---|---|
| 1 | **Plassering/site** (rom) | Rutenett med innendørs- og utendørsrom, eller egendefinert. Bad merkes "recommended" for noen arter. | Arver rommets lys, fuktighet, trekk og inne/ute. Utendørs gir værjustering. |
| 2 | **Lys** | Lysmålerknapp og fire kort: *full sun, part sun, shade, dark* | Plantens ønskede lys sammenlignet med faktisk lys påvirker vanningen. For mye eller lite lys gir advarsel. |
| 3 | **Avstand til vindu** | Glidebryter, standard **50 cm**, pluss et valg for vekstlys, og "Skip" | Lenger fra vinduet betyr mindre lys og dermed lavere vannbehov (lagt til i v2.6.4). |
| 4 | **Sist ompottet** | Liste med tidsrom og egendefinert dato | Grunnlag for neste ompottingsoppgave. |
| 5 | **Pottemateriale** | Fem valg med bilder. Noen valg utløser en advarsel om drenering. | Porøse materialer (terrakotta) gir hyppigere vanning. Tette materialer (plast, glasert keramikk, glass) gir sjeldnere. |
| 6 | **Pottestørrelse** | Glidebryter for diameter (standard 5 cm i gjennomgangen) | Mindre potte gir hyppigere vanning. |
| 7 | **Drenering (hull i bunnen?)** | Ja/Nei | Uten hull **reduserer Planta vanningsfrekvensen** for å unngå overvanning. |
| 8 | **Jordtype** | "All purpose potting mix" fremhevet, med "Show all". Blant valgene finnes LECA og **vann** (formering i vann). | Godt drenerende jord gir hyppigere vanning. Velger man "vann", kommer påminnelser om å bytte vann. |
| 9 | **Plantestørrelse** | Glidebryter for høyde (standard 70 cm), "Skip" | Påvirker trolig vannmengde og -behov. Hvordan er ikke publisert. |
| 10 | **Nær klimaanlegg (AC)?** | Ja/Nei | Planten **unntas fra justering etter utetemperatur**. |
| 11 | **Nær varmeovn/radiator?** | Ja/Nei | Tørker raskere, så vanningsfrekvensen **økes**. |
| 12 | **Sist vannet** | Liste: *i dag, i går, for omtrent en uke siden, for omtrent to uker siden, vet ikke/aldri* | Forankrer første vanningsdato (v2.2.0). Listen over valg kommer fra en brukeromtale gjengitt i et søkeresultat. **[SANNSYNLIG]** |
| 13 | **Gjødsling** | Tre kort med anbefaling. Trolig flytende gjødsel, gjødselpinner (langtidsvirkende) og ingen. | Pinner gir sjeldne påminnelser om nye pinner. Flytende gjødsel kombineres med vanning. Pinner kom i v2.2.0. **[BEKREFTET]** |
| 14 | **Aktive timer (vekstlys)** | Glidebryter, standard **14 t** | Lystimer per døgn. Utviklere har bekreftet at lengden spores, men ikke lysstyrken. |
| 15 | **Foto** | Kamera, galleri eller "Skip" | Profilbilde og journal. |
| 16 | **Navn** | Forhåndsutfylt (for eksempel "Monstera 1") | |

**Etterpå:** En lasteskjerm vises, deretter en bekreftelse med de første oppgavekortene (vanning og gjødsling) og valgene "Close" og "Go to plant". **[SANNSYNLIG]** Planen er da generert, og første vanning er regnet ut fra "sist vannet" og intervallet. **[BEKREFTET]** at sist vannet brukes til å synkronisere planen ([v2.2.0](https://support.getplanta.com/whats-new-in-this-version/)).

**Kjent svakhet fra brukere:** Det spørres ikke om tilstanden ved kjøp ("var jorden fuktig da du kjøpte den?"), og oppsettet tar lang tid når man har mange planter. **[SANNSYNLIG]** ([justuseapp](https://justuseapp.com/en/app/1410126781/planta-keep-your-plants-alive/reviews), [Planet Houseplant](https://planethouseplant.com/reviewing-planta-do-house-plant-apps-work/))

> **[FORSLAG]** Gjør bare art og rom obligatoriske. Alt annet bør ha standardverdier og "Hopp over", slik Planta gjør. Lagre `null` for ubesvarte felt, slik at algoritmen bruker nøytral faktor 1,0 for dem. Det gjør det lett å forbedre planen senere, når brukeren fyller inn mer.

### 1.4 Rom/"Sites"

- **Opprette:** Trykk "+" på oppgavesiden, velg "Add site", velg type og deretter innstillinger. **[BEKREFTET]** ([support](https://support.getplanta.com/how-do-i-edit-a-site/))
- **Innstillinger per site:** navn, **lys**, **fuktighet**, **trekk** (draft) og, for utendørs, **tak** (roof, altså om stedet er overdekket). Flere sites kan ligge i samme rom med ulike navn. **[BEKREFTET]** (samme kilde). Siten har også en bryter for vekstlys. **[SANNSYNLIG]** (screensdesign)
- Lyset beskrives ut fra vindusretning ("where are the windows facing"). **[SANNSYNLIG]** ([stef-nia.me](https://journal.stef-nia.me/blog/2023/planta-care-for-your-plants/), [YourStory 2022 via søk](https://yourstory.com/2022/07/planta-app-gardening-care-watering-fertiliser-lighting))
- **Fuktighetsnivåer** er "dry/normal/high" i appen **[BEKREFTET]** ([support](https://support.getplanta.com/about-plantas-watering-schedule/)). Plantas egen guide definerer dem slik: **lav 10–40 %, normal 40–60 %, høy 60–80 %+** **[BEKREFTET]** ([getplanta.com/discover/humidity](https://getplanta.com/discover/humidity))
- **Normal innetemperatur** er cirka **18–24 °C (65–80 °F)**. Varmere gir hyppigere vanning, kaldere gir sjeldnere. **[BEKREFTET]** ([getplanta.com](https://getplanta.com/article/how-does-planta-know-when-my-plant-needs-water))
- **Kjent begrensning:** Brukerne kan ikke sette temperatur per rom eller per sesong, og et rom behandles som én lyssone. **[SANNSYNLIG]** ([justuseapp](https://justuseapp.com/en/app/1410126781/planta-keep-your-plants-alive/reviews), [App Store-omtaler](https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781?see-all=reviews))
- **Flytte plante:** Gå til plantens innstillinger, velg "Room / Site" og velg eller opprett en site. Plantens plan følger den nye siten. **[BEKREFTET]** ([support](https://support.getplanta.com/how-do-i-move-a-plant-to-a-different-site/))
- **Planter i bakken** (in-ground) støttes. **[BEKREFTET]** ([support](https://support.getplanta.com/does-planta-work-for-in-ground-plants-too/))

---

## 2. Pleieoppgaver

### 2.1 Oppgavetyper

| Oppgave | Status | Merknad |
|---|---|---|
| Vanning | **[BEKREFTET]** | Gratis. Kan ikke slås helt av, men kan få egendefinert intervall (utviklersvar oktober 2026, gjengitt i søkeresultat). **[SANNSYNLIG]** |
| Gjødsling (flytende) | **[BEKREFTET]** | Premium. **Slås sammen med vanning** på samme dag. |
| Gjødselpinner (langtidsvirkende) | **[BEKREFTET]** | Valgfritt fra v2.2.0. |
| Tåkesprøyting | **[BEKREFTET]** | Kan slås av globalt: My Plants, Settings, Plant care, "Remind to mist". |
| Rengjøring (tørke av blader) | **[BEKREFTET]** | |
| Ompotting | **[BEKREFTET]** | Premium. Når ompotting registreres, **pauses gjødsling automatisk**, og vanningsplanen tilpasses de nye potteinnstillingene. |
| Beskjæring (prune) | **[BEKREFTET]** | Står i butikkbeskrivelsen. |
| Overvintring | **[BEKREFTET]** | Står i butikkbeskrivelsen. Gjelder utendørs- og balkongplanter. |
| Statusoppdatering ("progress update") | **[BEKREFTET]** | Foto og notat i journalen. Påminnelsen slås av under My Plants, Settings, Profile, "Remind me to update plant progress". I egne skjermbilder har den en pil i stedet for avkrysning, fordi den åpner en egen flyt. |
| Bytte vann | **[BEKREFTET]** | Når jordtypen er "vann" (formering). |
| Fjerne visne blomster ("flower snipping") | **[SANNSYNLIG]** | Nevnt i en App Store-omtale fra 2024. |
| Egendefinerte oppgaver | **[BEKREFTET]** | v3.114.0, 11. mai (trolig 2026). Tidligere fantes bare "add custom task" for én enkelt dag. |
| Behandlingsoppgaver fra Dr. Planta | **[SANNSYNLIG]** | Nummererte steg i en behandlingsplan, se kapittel 5. |
| Rotering | ikke funnet | Brukere har ønsket seg "biweekly rotation", som tyder på at det ikke finnes som standardoppgave. |

Kilder: [Google Play-beskrivelsen](https://play.google.com/store/apps/details?id=com.stromming.planta), [getplanta.com](https://getplanta.com/), [support: misting](https://support.getplanta.com/turn-off-misting-reminders/), [support: liquid fertilizer](https://support.getplanta.com/should-i-also-be-watering-when-i-use-liquid-fertilizer/), [getplanta: overwatering](https://getplanta.com/article/treatment/overwateringtlc), [support: propagation](https://support.getplanta.com/does-planta-have-support-for-propagation/), [App Store](https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781) og [omtaler med utviklersvar](https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781?see-all=reviews).

### 2.2 Hvordan vanningsintervallet settes (bekreftede faktorer)

Offisiell liste med 13 faktorer **[BEKREFTET]** ([support](https://support.getplanta.com/about-plantas-watering-schedule/), [getplanta.com](https://getplanta.com/article/how-does-planta-know-when-my-plant-needs-water)):

1. **Planteart:** Utgangspunktet. Naturlig miljø (tropisk eller tørt) og hardførhetssone. Ørkenplanter trenger mye mindre vann enn tropiske.
2. **Geografisk sted og lokalt klima.**
3. **Sesong:** varm eller kald sesong, og hvilken måned det er.
4. **Sanntidsvær:** regn, hetebølge, frost, storm, mye regn, lite sol og vind.
5. **Temperatur på stedet:** forskjell mellom inne og ute.
6. **Dagslystimer per døgn.**
7. **Pottetype:** materiale og om potten har dreneringshull.
8. **Pottestørrelse.**
9. **Jordtype.**
10. **Luftfuktighet på stedet:** tørr, normal eller høy.
11. **Lysforhold på stedet:** fra full sol til skygge, og avstand til vindu.
12. **Vekstlys:** ja eller nei, og aktive timer.
13. **Varmeovn eller klimaanlegg i nærheten.**

**Retningsregler** (Planta oppgir bare retningen, ikke størrelsen) **[BEKREFTET]**:

| Faktor | Retning |
|---|---|
| Terrakotta og andre porøse materialer | oftere |
| Plast, glasert keramikk, glass | sjeldnere |
| Liten potte | oftere |
| Ingen drenering | sjeldnere, for å unngå råte |
| Godt drenerende jord | oftere |
| Lav luftfuktighet | oftere |
| Varmt (over 24 °C) | oftere |
| Kaldt (under 18 °C) eller vinter | sjeldnere (gjelder også gjødsel) |
| Nær varmeovn | oftere |
| Nær klimaanlegg | unntatt fra justering etter utetemperatur |
| Mindre lys enn planten ønsker | endret behov, i praksis sjeldnere |
| Utendørs site og solrike innerom | påvirkes mest av været |

### 2.3 Justering underveis

- **Vær:** Planta henter vær fra mer enn 47 000 værstasjoner. Hetebølger og temperatur påvirker vanningsdatoene. Premium-brukere får varsler om ekstrem varme eller kulde, storm, mye regn og lite sol. Har det **regnet på en utendørs site**, får man et varsel med valget å **markere alle planter på siten som vannet**. **[BEKREFTET]** ([support](https://support.getplanta.com/how-does-planta-use-weather-data-to-give-accurate-care-advice/), [v2.4.0](https://support.getplanta.com/whats-new-in-this-version/)). Terskler for regnmengde og temperatur er ikke publisert.
- **Sesong og vinterdvale:** Om vinteren gir færre lystimer og lavere temperatur mindre vann og gjødsel. **[BEKREFTET]** ([getplanta.com](https://getplanta.com/article/how-does-planta-know-when-my-plant-needs-water)). Det finnes ingen eksplisitt "dvalemodus" for brukeren, og brukere klager over at planen ikke tar høyde for kalde rom eller tørr vinterluft. **[SANNSYNLIG]**
- **Tilbakemelding fra brukeren:**
  - Fullfører man tidlig, kommer bekreftelsen "Complete early?" (Ja/Nei), deretter spørsmålet "**Er jorden tørr?**" (Ja/Nei). Svarer man ja, **lærer appen og justerer framtidige påminnelser**. Et modalvindu, "Smart schedule", forklarer justeringen, og et kort viser for eksempel "**17 % watering increase**" med knappen "**Reset to original**". **[SANNSYNLIG]** ([screensdesign](https://screensdesign.com/apps/planta-plant-garden-care/), [showcase](https://screensdesign.com/showcase/planta-plant-garden-care))
  - Eldre versjoner (2020–2021) lærte ikke. Utviklerne svarte da at selvlærende vanning var et mål, og rådet til å bruke egendefinert plan i mellomtiden. **[BEKREFTET]** (utviklersvar 2021, [App Store](https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781?see-all=reviews))
  - På vanningsdagen spør appen om jorden fortsatt er fuktig. Er den det, slumrer man. **[SANNSYNLIG]** ([OnComputers 2022](https://oncomp.com/2022/01/p/))
  - Brukere melder at **slumring ikke endrer intervallet**, altså at gjentatt slumring ikke lærer noe. **[SANNSYNLIG]** (omtaler 2021)
- **Egendefinert plan:** Gå til plantens innstillinger, velg "Custom care", slå på egendefinert plan og velg antall dager mellom vanninger. Dette overstyrer algoritmen helt. **[BEKREFTET]** ([support](https://support.getplanta.com/how-do-i-create-a-custom-care-schedule-for-a-plant/)). Brukere har også rapportert ulike planer for varm og kald periode. **[SANNSYNLIG]**
- **Gjødseltype** endres under plantens innstillinger, valget "Fertilizer". **[BEKREFTET]** ([support](https://support.getplanta.com/change-fertilizing-option/))

### 2.4 Fullføre, slumre, hoppe over og angre

| Handling | Oppførsel | Status |
|---|---|---|
| **Fullføre** | Neste dato regnes **fra datoen da oppgaven faktisk ble fullført**, så intervallet nullstilles også ved tidlig eller sen vanning. | **[BEKREFTET]** (utviklersvar, gjengitt via søk, App Store JP). Merk at eldre omtaler hevder det motsatte. |
| **Fullføre tidlig** | Egen knapp, "Complete early", med Ja/Nei-bekreftelse og soil check. Det var tidligere ikke mulig. | **[SANNSYNLIG]** |
| **Endre utført dato** | Trykk på fullført oppgave, velg "Add details" og "Completed date". | **[BEKREFTET]** ([support](https://support.getplanta.com/change-scheduled-dates/)) |
| **Angre** | "Undo task" i oppgavedetaljen. | **[SANNSYNLIG]** (screensdesign) |
| **Slumre** | Ny påminnelse om **2 dager**. Det står i flere av Plantas egne artikler. Slumringen logges i plantens historikk. | **[BEKREFTET]** ([getplanta: monstera](https://getplanta.com/discover/watering/monstera), [fertilizing](https://getplanta.com/article/fertilizing), [v2.3](https://support.getplanta.com/whats-new-in-this-version/)) |
| **Hoppe over** | Finnes, også for flere oppgaver på én gang (v2.3). Trolig regnes neste dato ut som om oppgaven var gjort i dag, men uten logg. | Funksjonen er **[BEKREFTET]**, effekten er **[FORSLAG]** |
| **Bulk per rom** | Arket "Handlinger": Utfør alle, Slumre alle, Hopp over alle. I tillegg kan én oppgave brukes på alle planter i en site (v2.5). | **[BEKREFTET]** og egne skjermbilder |
| **Forsinket** | Merkes med antall dager forsinket. Egne skjermbilder viser "3m sent". | **[BEKREFTET]** (v2.3) |
| **Gjødsling og slumring** | En bruker melder at slumring av vanning kan gi ny gjødslingsoppgave for tidlig. | **[SANNSYNLIG]** |

### 2.5 "Today"- og "Upcoming"-skjermen

- **Segmentkontroll** "I dag" / "Kommende". **[BEKREFTET]** (egne skjermbilder, screensdesign)
- Oppgaver **grupperes per rom/site** som standard, med kort per rom. Sortering kan settes til **site, oppgave eller plante**, og en bryter styrer "Show completed tasks". **[SANNSYNLIG]** og **[BEKREFTET]** (v2.5: "sort to show only incomplete tasks", omtaler)
- Toppen viser en hilsen ("God morgen"), antall oppgaver og en oppsummering per type ("19 vanning, 19 statusoppdatering"). **[SANNSYNLIG]** (egne skjermbilder)
- En FAB "+" legger til oppgave, plante eller site uten å åpne planten (v2.5). **[BEKREFTET]**
- Under "Kommende" må man, ifølge brukere, inn på planten for å fullføre tidlig hvis det er flere oppgaver. **[SANNSYNLIG]**
- Plantens side har en vanntracker og en gjødseltracker (v2.1.0), og historikkfanen kan filtreres på handlingstype ("Watered/Fertilized", "Misted"). **[BEKREFTET]** og **[SANNSYNLIG]**

---

## 3. Påminnelser og varsler

- **Tidspunkt:** én global tid, "Remind me at", under My Plants, Settings, Notifications. Utviklerne fraråder vanning om natten. **[BEKREFTET]** ([support](https://support.getplanta.com/im-not-getting-notifications-task-reminders/), utviklersvar 2020)
- **Brytere:** flere varselbrytere, blant annet for oppgaver, vær og fellesskap. Tåkesprøyting og statusoppdatering slås av hver for seg. **[BEKREFTET]**
- **Gruppering:** Push-varselet ser ut til å samle dagens oppgaver ("Today's tasks") i stedet for å sende ett varsel per plante. Brukere med mer enn 30 planter synes listen likevel blir overveldende. **[SANNSYNLIG]** ([Planet Houseplant](https://planethouseplant.com/reviewing-planta-do-house-plant-apps-work/))
- **Ikke støttet:** alarmlignende varsler. Det har vært ønsket og vurdert. **[BEKREFTET]** (utviklersvar)
- **Værvarsler** er en Premium-funksjon og krever stedstilgang. **[BEKREFTET]**
- **Care Share:** Pleieplanen deles med familie eller venner, og fullførte oppgaver synkroniseres i sanntid. **[BEKREFTET]** ([Google Play](https://play.google.com/store/apps/details?id=com.stromming.planta))

> **[FORSLAG]** Send ett daglig sammendrag på brukerens valgte tidspunkt ("Du har 5 oppgaver i dag: 3 vanning, 1 gjødsling, 1 tåkesprøyting"). Send i tillegg separate, hendelsesstyrte varsler ved vær (frost eller hete for utendørsplanter) og en ukentlig påminnelse om forsinkede oppgaver. Har man ikke åpnet appen på tre dager, bør det ikke sendes flere varsler om samme forsinkede oppgave før den er håndtert.

---

## 4. Lysmåler og lysklassifisering

- **Fire lysnivåer** for siter og planter: **full sun, part sun, shade, dark**. **[SANNSYNLIG]** (ikonene beskrevet hos screensdesign, og egne skjermbilder kan bekrefte de norske navnene)
- **Lysmåleren** (Premium) bruker kameraet. Instruksjonen er å rette det mot det lyseste vinduet. Resultatet vises som et nivå ("Dark", "full sun south-facing") og ikke som rå lux. Et infovindu gir fem tips om bruk. **[SANNSYNLIG]** (screensdesign)
- **Anbefalinger:** Måleren viser hvilke planter som trives i rommet, for eksempel skyggetålende planter i rom uten vindu. **[BEKREFTET]** ([getplanta.com](https://getplanta.com/), [Google Play](https://play.google.com/store/apps/details?id=com.stromming.planta)). Når en plante legges i et rom, sier appen om lyset passer eller ikke. **[SANNSYNLIG]** (YourStory)
- **Kjent svakhet:** Målingen varierer mye med noen centimeters forskjell, men lagres som én verdi for hele rommet. **[SANNSYNLIG]** (omtaler)
- **Lux-terskler** er **ikke publisert** av Planta. Plantas guide om vekstlys anbefaler 8–16 timer lys per døgn, 10–14 timer for de fleste planter og aldri 24 timer. Lampen bør stå 20–50 cm fra planten med 4000–6500 K. **[BEKREFTET]** ([getplanta.com/discover/growlights](https://getplanta.com/discover/growlights))

> **[FORSLAG] – lux-terskler (ikke Planta-tall).** Basert på vanlige verdier i lysmålerapper for planter og hagebruksliteratur. Mål midt på dagen, ved planten, med kameraet eller lyssensoren rettet mot vinduet:
>
> | Nivå | Lux (cirka) | Typisk situasjon |
> |---|---|---|
> | Mørkt (dark) | < 500 | Mer enn 3 m fra vindu, nordvendt hjørne, gang |
> | Skygge / lavt indirekte (shade) | 500–2 500 | 1–3 m fra vindu, eller nordvindu |
> | Delvis sol / sterkt indirekte (part sun) | 2 500–10 000 | Nær øst- eller vestvindu, eller bak gardin ved sørvindu |
> | Full sol / direkte (full sun) | > 10 000 | I sør- eller vestvindu med direkte sol flere timer |
>
> Juster terskelen etter sesong og breddegrad, for eksempel ved å la målinger i desember telle opp ett nivå i Norge. Lagre både rå lux, tidspunkt og klassifisering. Gi heller en anbefaling om å måle flere ganger enn å stole på én måling.
>
> **Uten måler:** Estimer nivået fra vindusretning og avstand. Sør eller vest under 1 m gir full sol. Øst under 1 m, eller sør/vest 1–2 m, gir delvis sol. Nord under 1 m, eller hvilken som helst retning 2–3 m unna, gir skygge. Over 3 m eller ingen vindu gir mørkt.

---

## 5. Dr. Planta (diagnose)

- **Tilgang:** Stetoskopfanen i bunnmenyen, valget "Diagnose a plant". Det er en Premium-funksjon. **[BEKREFTET]** ([support](https://support.getplanta.com/how-can-i-find-dr-planta/))
- **Dekker:** gule blader, brune flekker, skadedyr ("mysterious bugs") og svak vekst. **[BEKREFTET]** ([Google Play](https://play.google.com/store/apps/details?id=com.stromming.planta)). I gjennomgangen er "Overwatered" en mulig diagnose. Plantas egne behandlingsartikler handler om overvanning og undervanning, soppmygg, tusenbein og lignende. **[SANNSYNLIG]**
- **Utvikling:**
  - Eldre versjon (cirka 2021): spørsmål med faste svaralternativer, en slags chatbot. Brukerne syntes den var "basic and stops after a few prompts" og ville kunne laste opp foto og fritekst. **[SANNSYNLIG]**
  - Nyere versjon: AI-basert ("8+ years plant knowledge"), og interne planteeksperter vurderer komplekse saker. **[BEKREFTET]** (Google Play)
- **Nåværende flyt (2024–2026)** **[SANNSYNLIG]** ([screensdesign](https://screensdesign.com/apps/planta-plant-garden-care/)):
  1. Hub med "Auto diagnose", tagger for vanlige problemer og kortet "Contact the Experts".
  2. Velg plante fra egen samling.
  3. Kameraveiledning: hele planten, nærbilde av blad og en ekstra vinkel.
  4. **Oppfølgingsspørsmål** (Ja/Nei/Vet ikke): Ser du snegler? Larver? Skadedyr? Trips? Ble planten gjødslet som planlagt? Står den nær en varmeovn?
  5. Lasteskjermene "Planta AI at work" og "Diagnosis in Progress".
  6. **Resultat:** primærdiagnose med sikkerhetsgrad (for eksempel "Overwatered, 60 %"), alternative diagnoser og knappen "**Start treatment plan**".
  7. Valgfritt: send rapport til ekspertteamet med fritekst og e-postbekreftelse.
- **Behandlingsplan og pleieplan:**
  - Planen består av nummererte steg man huker av. **[SANNSYNLIG]**
  - "Plant Hospital" viser hvilke planter som trenger ekstra oppmerksomhet. Den kom i v2.1.0 sammen med behandlingsplaner. **[BEKREFTET]** ([What's new](https://support.getplanta.com/whats-new-in-this-version/))
  - Ved overvanning bekrefter Plantas egen guide at man (a) slumrer vanningen til planten er restituert, (b) legger inn en ompottingsoppgave slik at Planta tilpasser vanningsplanen til de nye innstillingene, og at (c) **gjødsling pauses automatisk etter ompotting**. **[BEKREFTET]** ([getplanta: overwateringtlc](https://getplanta.com/article/treatment/overwateringtlc))

> **[FORSLAG] – behandlingsplanens effekt på planen**
>
> | Diagnose | Endring i planen | Varighet |
> |---|---|---|
> | Overvanning | Vanningsfaktor × 0,7, krav om soil check før hver vanning, gjødsling satt på pause, ompottingsoppgave hvis røttene er skadet | 4–6 uker, deretter oppfølgingsoppgave "Sjekk planten" |
> | Undervanning | Vanningsfaktor × 1,2, én ekstra vanning nå | 2–3 uker |
> | Skadedyr (trips, spinnmidd, ullus) | Isoler planten, og legg til gjentatt oppgave "Behandle/spyl" hver 5.–7. dag × 3–4. Pause gjødsling. | 3–4 uker |
> | Soppmygg | La jorden tørke mer (faktor 0,8), legg til gule limfeller, ny sjekk etter 2 uker | 4 uker |
> | For lite lys (lange, bleke skudd) | Oppgave "Flytt nærmere vindu", oppdater lysnivå og regn ut planen på nytt | engang |
> | For mye sol (brune og bleke flekker) | Oppgave "Flytt fra direkte sol", oppdater lysnivå | engang |
> | Næringsmangel (gule eldre blader, i vekstsesong) | Gjødsling × 1,5 frekvens i en periode | 6 uker |
>
> Behandlingen lagres som `TreatmentPlan { diagnosis, startedAt, endsAt, steps[], scheduleOverrides{} }`. Overstyringene legges på toppen av normalplanen og fjernes automatisk ved `endsAt` eller når brukeren svarer "Planten er frisk" på oppfølgingsoppgaven.

---

## 6. Plantedatabasen: felter per art

Bekreftet eller observert i appen ([Southwest Shadow](https://southwestshadow.com/ae/keep-your-plants-alive-with-planta/), [UW Media Fluency](https://mediafluency.sjmc.wisc.edu/?p=4810), [support](https://support.getplanta.com/about-plantas-watering-schedule/)) **[SANNSYNLIG]** med mindre annet står:

- **Navn:** vitenskapelig navn og trivialnavn på flere språk. Egne skjermbilder viser norske navn.
- **Oversikt:** "lifestyle" (for eksempel innendørs, utendørs, ettårig eller flerårig) og dimensjoner (høyde og bredde).
- **Vann:** hvordan og når, tegn på vannbehov, en sjekkliste før vanning og metoder (ovenfra, bunnvanning, vannbad). **[BEKREFTET]** ([monstera-guide](https://getplanta.com/discover/watering/monstera))
- **Lysbehov:** foretrukket nivå blant de fire.
- **Flytende gjødsling:** egen seksjon. **[BEKREFTET]** (support)
- **Luftfuktighet** og **temperaturpreferanse**.
- **Rengjøring.**
- **Giftighet** for mennesker og kjæledyr. Mangler for noen arter.
- **Vekstsesong.**
- **Naturlig habitat og hardførhetssone.** **[BEKREFTET]** (support)
- **Anbefalt jordtype** ("recommended type"). **[BEKREFTET]** (overwatering-artikkel)
- **Vanskelighetsgrad** brukes til anbefalinger etter ferdighetsnivå. **[SANNSYNLIG]**
- **"Problems and Pests"-fane** per art. **[SANNSYNLIG]** (screensdesign)
- **Kjent svakhet:** Gjødselanbefalingen er nesten alltid "all purpose fertilizer". **[SANNSYNLIG]** (omtaler)

> **[FORSLAG] – minimum datamodell per art**
> ```
> Species {
>   id, scientificName, commonNames{nb,en,...}, family, imageUrl
>   origin: "tropical" | "arid" | "temperate" | "mediterranean" | "subtropical"
>   lifestyle: "indoor" | "outdoor" | "both"; lifecycle: "annual" | "perennial" | "bulb"
>   difficulty: 1..5
>   light: { min: LightLevel, ideal: LightLevel, max: LightLevel }   // dark|shade|part_sun|full_sun
>   water: { baseIntervalDays: number, dryness: "keep_moist" | "top_dry" | "half_dry" | "fully_dry" }
>   humidity: "low" | "normal" | "high"; misting: boolean
>   tempMinC, tempIdealMinC, tempIdealMaxC, hardinessZone?
>   soil: "all_purpose" | "cactus" | "orchid" | "aroid" | ...
>   fertilizer: { type: "all_purpose" | "cactus" | "orchid" | ..., intervalDaysGrowing: number, intervalDaysDormant: number | null }
>   growingSeason: { startMonth: 3, endMonth: 9 }   // nordlig halvkule, speiles for sørlig
>   dormancy: { winterWaterFactor: number }          // f.eks. 0.5 kaktus, 0.8 tropisk
>   repotEveryMonths: 12..36; pruneMonths?: number[]; cleanEveryDays?: number
>   toxicity: { humans: bool, cats: bool, dogs: bool, note }
>   matureSize: { heightCm, widthCm }
>   commonProblems: ProblemId[]
> }
> ```

---

## 7. Konkrete tall og regler funnet

| Tall/regel | Status | Kilde |
|---|---|---|
| Slumring gir ny påminnelse om **2 dager** | BEKREFTET | [getplanta monstera](https://getplanta.com/discover/watering/monstera), [fertilizing](https://getplanta.com/article/fertilizing) |
| Mer enn **30 parametere** (2024) og **mer enn 100 variabler** (Quick Add, 2026) | BEKREFTET | [getplanta.com](https://getplanta.com/), [GMG](https://gardenmediagroup.com/client-news/planta-launches-unparalleled-quick-add-tool-that-identifies-complete-growing-environment/) |
| Normal innetemperatur **18–24 °C** | BEKREFTET | [getplanta artikkel](https://getplanta.com/article/how-does-planta-know-when-my-plant-needs-water) |
| Fuktighet: lav 10–40 %, normal 40–60 %, høy 60–80 % | BEKREFTET | [discover/humidity](https://getplanta.com/discover/humidity) |
| Vekstlys **8–16 t** per døgn, 10–14 t for de fleste, 20–50 cm fra planten | BEKREFTET | [discover/growlights](https://getplanta.com/discover/growlights) |
| Mer enn 47 000 værstasjoner | BEKREFTET | [support vær](https://support.getplanta.com/how-does-planta-use-weather-data-to-give-accurate-care-advice/) |
| Gjødsling og vanning slås sammen på samme dag | BEKREFTET | [support](https://support.getplanta.com/should-i-also-be-watering-when-i-use-liquid-fertilizer/) |
| Ompotting setter gjødsling på pause automatisk | BEKREFTET | [overwateringtlc](https://getplanta.com/article/treatment/overwateringtlc) |
| Neste vanning regnes fra faktisk utført dato | BEKREFTET (utviklersvar) | App Store JP, via søk |
| Etter gjødsling: sjekk etter cirka 1 time at potten ikke står i vann | BEKREFTET | [fertilizing](https://getplanta.com/article/fertilizing) |
| Standardverdier ved ny plante: 50 cm fra vindu, 14 aktive lystimer, høyde 70 cm | SANNSYNLIG | [screensdesign](https://screensdesign.com/apps/planta-plant-garden-care/) |
| Eksempel på læring: "+17 % vanning" med "Reset to original" | SANNSYNLIG | screensdesign |
| Dr. Planta-eksempel: "Overwatered, 60 %" | SANNSYNLIG | screensdesign |
| Gjødsling cirka annenhver uke (oppfattet som for ofte) | SANNSYNLIG | [Planet Houseplant](https://planethouseplant.com/reviewing-planta-do-house-plant-apps-work/) |
| Gjødsling bare i vekstsesongen mars–september | **ikke funnet**. Planta sier bare "less fertilizer in winter". | – |

---

## 8. Forslag til algoritme for egen app

> Alt i dette kapitlet er **[FORSLAG]**, ikke bekreftet Planta-logikk. Det er laget for å gi omtrent samme oppførsel og samme UX-signaler som Planta, med enkel og forklarbar matematikk.

### 8.1 Vanningsintervall

```
intervalDays = species.water.baseIntervalDays     // f.eks. 7 for monstera, 21 for kaktus
             × fLight × fPotMaterial × fPotSize × fDrainage × fSoil
             × fHumidity × fTemp × fHeatSource × fSeason × fGrowLight
             × fLearned                            // brukerens tilbakemeldinger
             × fTreatment                          // aktiv behandlingsplan
intervalDays = clamp(round(intervalDays), 1, 60)
```

| Faktor | Verdier (forslag) |
|---|---|
| `fLight` (faktisk sammenlignet med ideelt lys) | 2 trinn mørkere: 1,5 · 1 trinn mørkere: 1,25 · likt: 1,0 · 1 trinn lysere: 0,85 |
| `fLight`, avstand til vindu | under 0,5 m: 0,9 · 0,5–1,5 m: 1,0 · 1,5–3 m: 1,15 · over 3 m: 1,3. Brukes bare hvis lysnivå ikke er målt. |
| `fPotMaterial` | terrakotta/umalt leire: 0,8 · tre/stoff/kokos: 0,85 · plast: 1,0 · glasert keramikk: 1,1 · glass/metall: 1,15 |
| `fPotSize` (diameter) | under 10 cm: 0,75 · 10–15 cm: 0,9 · 15–25 cm: 1,0 · 25–35 cm: 1,15 · over 35 cm: 1,3 |
| `fDrainage` | ja: 1,0 · nei: 1,3, med advarsel ved valg |
| `fSoil` | kaktusjord/mineralsk: 0,85 · aroid/bark/orkidé: 0,85 · allround: 1,0 · torvrik/fuktighetsbevarende: 1,15 · LECA/semi-hydro: egen modell ("fyll reservoar") |
| `fHumidity` | lav: 0,85 · normal: 1,0 · høy: 1,15 |
| `fTemp` (innetemperatur eller ute-prognose) | under 15 °C: 1,4 · 15–18: 1,15 · 18–24: 1,0 · 24–28: 0,85 · over 28: 0,7 |
| `fHeatSource` | nær varmeovn i fyringssesongen: 0,8 · nær AC: ignorer `fTemp` fra utevær |
| `fGrowLight` | lys på, 12–16 t: sett `fSeason` til 1,0 (opphever vinterreduksjon) |
| `fSeason` | vekstsesong (mars–september, nordlig halvkule): 1,0 · overgang (oktober, februar): 1,2 · dvale (november–januar): `1 / species.dormancy.winterWaterFactor`, for eksempel 2,0 for kaktus og 1,25 for tropiske |
| `fLearned` | starter på 1,0 og justeres, se 8.3. Begrenses til 0,6–1,6. |

Utendørs og i bakken: Hopp over `fPot*`. Legg til en værmodell der nedbør over 5 mm de siste 24 t gjør at vanningen regnes som fullført (med varsel og "Marker alle som vannet"), og over 10 mm flytter neste vanning. Hetebølge (makstemperatur over 28 °C) trekker neste vanning 1–2 dager fram. Frostvarsel (under 0 °C neste natt) gir varsel om å beskytte eller ta inn plantene, men endrer ikke vanningen.

Vis alltid **hvorfor** (inspirert av Plantas "Smart schedule"-kort), for eksempel: "Hver 9. dag – terrakotta (−20 %), nær vindu, vinter (+25 %)".

### 8.2 Andre oppgaver

| Oppgave | Forslag til regel |
|---|---|
| Gjødsling (flytende) | Hver `fertilizer.intervalDaysGrowing` (14–28) i vekstsesongen. I dvaleperioden ingen, eller `intervalDaysDormant`. Legges samme dag som nærmeste vanning (± 3 dager), slik at oppgavene slås sammen til "Vann + gjødsle". Pauses i 6 uker etter ompotting og ved aktiv behandling. |
| Gjødselpinner | Hver 60.–90. dag i vekstsesongen, ingen i dvaleperioden. |
| Tåkesprøyting | Bare hvis `species.misting` er satt og site-fuktigheten er lav eller normal. Hver 2.–4. dag, sjeldnere om vinteren hvis rommet er kaldt. Kan slås av globalt. |
| Rengjøring | Hver 30.–60. dag, for planter med store blader. |
| Ompotting | `lastRepotted + species.repotEveryMonths`, men bare med forfall i mars–mai. Er datoen passert utenom sesong, skyves den til neste 1. mars. |
| Beskjæring og overvintring | Faste månedsvinduer per art (`pruneMonths`, `overwinterMonth`). |
| Statusoppdatering (foto) | Hver 30. dag. Kan slås av. Åpner kameraflyt i stedet for avkrysning. |
| Rotering (ikke i Planta) | Hver 14. dag for planter i vinduskarm. Valgfri. |
| Bytte vann (formering) | Hver 7. dag. |

### 8.3 Tilbakemelding og læring

Brukeren svarer på "Er jorden tørr?" ved fullføring eller slumrer en vanning:

```
if action == "complete" and soilDry == true and daysSinceLast < interval * 0.8:
    fLearned *= 0.9     # planten tørker fortere enn antatt
if action == "snooze" and soilDry == false:
    fLearned *= 1.08    # fortsatt fuktig, så sjeldnere neste gang
if action == "complete" and soilDry == false:
    (ingen endring, men logg det; gjentatt 3 ganger gir hint om overvanning)
if overdue > interval * 0.5 and user reports "soil very dry / wilting":
    fLearned *= 0.9
fLearned = clamp(fLearned, 0.6, 1.6)
```

- Vis endringen som "Vanning økt med X %" med knappen **"Tilbakestill"**, slik Planta gjør.
- Lær **per plante** og nullstill læringen når potte, jord eller rom endres, eller når sesongen skifter.

### 8.4 Livssyklus for en oppgave

```
Task { id, plantId, type, dueDate, status: pending|done|skipped|snoozed, completedAt?, snoozedUntil?, note?, photo? }

complete(t, date=today):  t.status=done, t.completedAt=date → neste.dueDate = date + interval (alltid fra faktisk dato)
skip(t):                  t.status=skipped → neste.dueDate = today + interval (logges, teller ikke som vannet)
snooze(t, days=2):        t.dueDate = today + days (logges i historikk; påvirker ikke intervallet uten soil-svar)
undo(t):                  gjenopprett forrige status og dueDate
editCompletedDate(t, d):  regn ut neste.dueDate på nytt fra d
merge:                    vann + gjødsling samme dag → ett kort "Vann med gjødsel"
overdue:                  vis "X dager sent", og la den bli stående (ikke dupliser)
bulk(site, action):       bruk action på alle oppgaver i siten i dag
```

Sett tidspunktet til lokal midnatt i brukerens tidssone. "I dag" er da alle oppgaver med `dueDate <= today` (forsinkede øverst, gruppert per rom), og "Kommende" er de neste 14 dagene, gruppert per dato.

### 8.5 Rekkefølge for spørsmål (anbefalt for egen app)

Art, rom, lys (måling eller fire kort), avstand til vindu, pottemateriale, diameter, drenering, jord, sist vannet (fem valg), sist ompottet, gjødseltype, foto og navn. Alt etter rom kan hoppes over og har standardverdier. Vis planen umiddelbart, med forklaring, og tilby "Forbedre nøyaktigheten" senere for felt som ble hoppet over.

---

## 9. Hull: hva som ikke er funnet

- Ingen eksakte formler, vekter, lux-terskler eller regn- og temperaturterskler fra Planta.
- Ingen offentlig liste over alle diagnoser i Dr. Planta, og ingen offisiell beskrivelse av hvordan behandlingsplanen endrer ordinære oppgaver, utover pause i gjødsling og slumring av vanning ved overvanning.
- Det er ikke bekreftet om gjødsling stopper helt i bestemte måneder. Planta sier bare "mindre om vinteren".
- Reddit-tråder kunne ikke hentes direkte fordi API-et ble blokkert. Brukerinnsikt kommer derfor fra App Store-omtaler, justuseapp og anmeldelser.

## Kilder

**Planta, offisielle kilder**
- https://support.getplanta.com/about-plantas-watering-schedule/
- https://getplanta.com/article/how-does-planta-know-when-my-plant-needs-water
- https://support.getplanta.com/how-does-planta-use-weather-data-to-give-accurate-care-advice/
- https://support.getplanta.com/location-data-is-needed-for-weather-information-to-work/
- https://support.getplanta.com/whats-new-in-this-version/
- https://support.getplanta.com/change-scheduled-dates/
- https://support.getplanta.com/how-do-i-create-a-custom-care-schedule-for-a-plant/
- https://support.getplanta.com/change-fertilizing-option/
- https://support.getplanta.com/should-i-also-be-watering-when-i-use-liquid-fertilizer/
- https://support.getplanta.com/how-do-i-edit-a-site/
- https://support.getplanta.com/how-do-i-move-a-plant-to-a-different-site/
- https://support.getplanta.com/turn-off-misting-reminders/
- https://support.getplanta.com/im-not-getting-notifications-task-reminders/
- https://support.getplanta.com/how-can-i-find-dr-planta/
- https://support.getplanta.com/does-planta-have-support-for-propagation/
- https://support.getplanta.com/does-planta-work-for-in-ground-plants-too/
- https://support.getplanta.com/how-do-i-change-the-type-of-one-of-my-plants/
- https://getplanta.com/article/treatment/overwateringtlc
- https://getplanta.com/article/fertilizing
- https://getplanta.com/discover/watering/monstera
- https://getplanta.com/discover/humidity
- https://getplanta.com/discover/growlights
- https://getplanta.com/ og https://getplanta.com/discover
- https://play.google.com/store/apps/details?id=com.stromming.planta
- https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781 (beskrivelse, versjonshistorikk og utviklersvar i `?see-all=reviews`)
- https://apps.apple.com/jp/app/id1410126781
- https://gardenmediagroup.com/client-news/planta-launches-unparalleled-quick-add-tool-that-identifies-complete-growing-environment/
- https://www.prweb.com/releases/planta-the-plant-app-reaches-6-million-users-and-launches-new-discover-feature-862944738.html

**Tredjepart**
- https://screensdesign.com/apps/planta-plant-garden-care/ (UI-gjennomgang, den viktigste kilden til flyt)
- https://screensdesign.com/showcase/planta-plant-garden-care
- https://journal.stef-nia.me/blog/2023/planta-care-for-your-plants/
- https://southwestshadow.com/ae/keep-your-plants-alive-with-planta/
- https://mediafluency.sjmc.wisc.edu/?p=4810
- https://planethouseplant.com/reviewing-planta-do-house-plant-apps-work/
- https://justuseapp.com/en/app/1410126781/planta-keep-your-plants-alive/reviews
- https://oncomp.com/2022/01/p/
- https://www.imore.com/apps/planta-is-a-pricey-but-detailed-houseplant-care-iphone-app-for-indoor-gardeners
- https://plantidentifierfree.app/blog/is-planta-worth-it og https://plantidentifierfree.app/blog/greg-vs-planta (konkurrentens blogg, så tolkes med forsiktighet)
- https://yourstory.com/2022/07/planta-app-gardening-care-watering-fertiliser-lighting (sitert via søkeresultat, siden ga 403)
- Egne skjermbilder: `docs/research/02-planta-skjermbilder.md`
