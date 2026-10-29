# 01 – Kartlegging av Planta (web-research)

**Formål:** Grunnlag for å lage en egen planteapp som dekker det Planta gjør, spesielt det som er låst bak Premium.
**Research-dato:** 2026-10-28
**Metode:** WebSearch og WebFetch mot Plantas egne sider (getplanta.com, support.getplanta.com), App Store (NO/US/AE), Google Play (US), presseomtaler, UI-gjennomganger (screensdesign.com, Pratt IxD), anmeldelsesaggregatorer og Reddit (via Pullpush-arkivet).

> **Merk om domene:** Appen bruker **getplanta.com** og **support.getplanta.com**. «planta.app» er ikke domenet de bruker.
> **Merk om kildekvalitet:** Hjelpesenteret er offisielt, men flere artikler er sist oppdatert 2023–2024. Presseomtalene er ofte 2020–2023. Gratis/premium-grensen har flyttet seg over tid, og det står der kildene er uenige.

### Tegnforklaring for sikkerhet
- ✅ **Bekreftet**: offisiell Planta-kilde, eller to eller flere uavhengige kilder sier det samme
- 🟡 **Sannsynlig**: én troverdig kilde (f.eks. UI-gjennomgang med video eller detaljert brukerrapport)
- ❓ **Usikkert/motstridende**: kildene er uenige eller utdaterte
- ⬜ **Ukjent**: fant ingen kilde

---

## 0. Fakta om appen og selskapet

| Felt | Verdi | Sikkerhet | Kilde |
|---|---|---|---|
| Utvikler | Planta AB, Atlasgatan 14, 113 20 Stockholm | ✅ | Google Play |
| Grunnlagt | 2017 eller 2018, Stockholm (kildene er uenige) | ❓ | perishablenews.com (2018); søkeresultat-profil (2017) |
| CEO (2026) | Jesper Svenson | 🟡 | [perishablenews.com, 26.03.2026](https://perishablenews.com/floral/planta-launches-unparalleled-quick-add-tool-that-identifies-complete-growing-environment/) |
| Første iOS-versjon | 7. nov. 2018 | 🟡 | [screensdesign.com](https://screensdesign.com/apps/planta-plant-garden-care/) |
| Android | Finnes i dag (pakkenavn `com.stromming.planta`). I 2020 fantes den **ikke** på Android | ✅ | Google Play; Reddit-kommentar 2020 |
| Brukere | «10 millioner planteelskere, 40 millioner planter» (2026). Tidligere: 6 mill. (nov. 2022) og 7 mill. | ✅ | Google Play; [social.plus](https://www.social.plus/customer-story/planta) |
| Vurdering iOS | 4,8 (114K vurderinger, US); 4,6 (3,6K, NO). Editors' Choice | ✅ | App Store US/NO |
| Vurdering Android | 4,1–4,2 (ca. 21K anmeldelser), 1M+ nedlastinger, Editors' Choice | ✅ | Google Play (hentet 2026-10-28) |
| Siste versjon | iOS 3.124.0 (19. okt.); Google Play oppdatert 26. okt. 2026 | ✅ | App Store, Google Play |
| Språk | Engelsk, dansk, nederlandsk, fransk, tysk, italiensk, japansk, koreansk, **norsk bokmål**, **norsk nynorsk**, spansk og svensk (12 språk) | ✅ | [App Store NO](https://apps.apple.com/no/app/planta/id1410126781) |
| Plattform | Kun iPhone (ingen egen iPad- eller Watch-app er nevnt) | 🟡 | App Store JP-oppføring (ifølge søkeresultat) |
| Estimert omsetning | 250–450K USD/mnd (motstridende tall) | ❓ | [screensdesign showcase](https://screensdesign.com/showcase/planta-plant-garden-care) |

---

## 1. Komplett funksjonsliste (med gratis/premium)

### 1.1 Oversikt: gratis vs. premium

Plantas egen hjelpeside ([Do Planta offer a free trial of premium?](https://support.getplanta.com/do-planta-offer-a-free-trial-of-premium/)) sier at gratisversjonen gir «limited access» og at disse krever abonnement: **Plant Identification, Care schedules – other than watering, Dr. Planta, Light meter, Plant recommendations**.

I et utviklersvar i App Store (AE, des. 2023) står det at gratisversjonen kan brukes **uten tidsbegrensning** og gir **vanningspåminnelser**, mulighet til å **legge til så mange rom (sites) og planter du vil**, og info om egnede plasseringer.

| Funksjon | Gratis | Premium | Sikkerhet | Kommentar |
|---|---|---|---|---|
| Legge til planter (ubegrenset antall) | ✅ | ✅ | ✅ | Ingen plantegrense i Planta (en grense på tre planter som nevnes på nett, gjelder en annen app, Plantfie) |
| Sites/rom (ubegrenset) | ✅ | ✅ | ✅ | Utviklersvar App Store AE |
| Plantesøk i databasen + plantedetaljer/pleieinfo | ✅ | ✅ | ✅ | Plantinfo vises gratis (Gizmodo 2020, tropicallylemony 2023) |
| Vanningspåminnelser | ✅ | ✅ | ✅ | Kjernen i gratisversjonen |
| Snooze («utsett 2 dager») og hopp over | ✅ | ✅ | ✅ | Gizmodo, Planta-artikkel, Reddit |
| Egendefinert vanningsintervall (Custom care) | ✅ (trolig) | ✅ | 🟡 | Google Play-anmelder (2026) med gratisversjon sier man kan «tailor the water» og hoppe over |
| Gjødslingspåminnelser | ❌ | ✅ | ✅ | Flere kilder; nytt planteskjema viser «Fertilize» med premium-merke |
| Ompotting, beskjæring, rengjøring, tåkesprøyting, overvintring | ❌ | ✅ | ✅ | «Care schedules other than watering» er premium. Gratisbrukere kan se dem i «Upcoming»-fanen (Reddit 2025), men ikke registrere ompotting/rengjøring (Reddit 2026) |
| Vekstlys (grow light) på plante | ❌ | ✅ | 🟡 | Reddit 2026 (bruker som byttet fra premium til gratis) |
| Gjennomsnittstemperatur dag/natt for rom | ❌ | ✅ | 🟡 | Reddit 2026; fuktighet kan fortsatt endres gratis |
| Plantegjenkjenning (foto) | ❌ (ev. begrenset) | ✅ | ❓ | Offisielt premium. Én omtale nevner «et begrenset antall gjenkjenninger per måned» gratis, men det er ikke bekreftet |
| Dr. Planta (diagnose) | ❌ | ✅ | ✅ | Offisiell hjelpeside |
| Lysmåler | ❌ | ✅ | ✅ | Offisiell; knappen «Measure using light meter» viser seg å være premium først når man trykker |
| Planteanbefalinger | ❌ | ✅ | ✅ | Offisiell. Merk at tropicallylemony (2023) skrev at anbefalinger var gratis, så det er uenighet |
| Værvarsler (hete/kulde/storm/regn/lite sol) | ❌ | ✅ | ✅ | Changelog 2.4.0: «Premium users: weather alerts…» |
| Live vær i selve vanningsplanen | ✅? | ✅ | ❓ | Changelog 2.4.0 nevner live vær uten premium-merke, men en Google Play-anmelder (2026) nevner «weather alerts» som premium |
| Care Share (invitere familie/plantepasser) | ❌ | ✅ | ✅ | Offisiell hjelpeside |
| Dele konto ved å logge inn med samme e-post | ✅ | ✅ | ✅ | Offisiell hjelpeside |
| Fotologg/progresjon/notater | ✅ | ✅ | 🟡 | tropicallylemony 2023: «notes, photos, progress updates» er gratis |
| Historikk | ✅ (trolig) | ✅ | ⬜/🟡 | Ingen kilde sier at historikk er låst |
| Wishlist (ønskeliste) | ✅? | ✅ | ⬜ | Prisnivå ikke oppgitt |
| Community (feed/grupper) | ⬜ | ⬜ | ⬜ | Ingen kilde oppgir om dette er gratis eller premium |
| Planta Market (butikk) | ⬜ | ⬜ | 🟡 | Funksjonen finnes; tilgang er ikke beskrevet |
| E-posthjelp fra planteeksperter | ❌ | ✅ | ✅ | Utviklersvar 2020/2021: «Premium subscribers can email…» |
| Quick Add (AI-skanning av hele oppsettet) | ⬜ | ⬜ | ⬜ | Ny i mars 2026 (iOS først); pris/tilgang ikke oppgitt |
| Meta AI-briller (legg til plante ved å se på den) | ⬜ | ⬜ | 🟡 | Nevnt i App Store-beskrivelsen |

---

### 1.2 Detaljer per funksjon

#### A. Onboarding (første oppstart) 🟡
Kilde: [screensdesign.com (videogjennomgang, 19 kapitler)](https://screensdesign.com/apps/planta-plant-garden-care/), [Pratt IxD-kritikk 2025](https://ixd.prattsi.org/2025/09/design-critique-planta-ios-app/), [The Charger Account 2022](https://www.thechargeraccount.com/post/planta)

1. Velkomstskjerm med «Get Started».
2. Quiz:
   - **Hvor er plantene** (flervalg, f.eks. inne/ute)
   - **Mål** («What can we help you with?»: «Get help with a sick plant», «Get water and care reminders», «Identify a plant»)
   - **Antall planter** (6 kort, fra «None» til «Jungle owner»)
   - **Interessenivå** (lav/middels/høy)
   - **Ferdighetsnivå** (5 valg, fra «Hopeless»/lav til «master»)
3. «Warm-up»-skjermer som forklarer hvorfor appen trenger **posisjon** (vær) og **varsler**, deretter systemdialogene og iOS-sporingsdialogen.
4. Registrering med Apple, Google eller e-post, pluss en sosialt bevis-skjerm («~10 mill. brukere»).
5. Lasteskjerm.
6. **Betalingsmur rett etter quizen** (myk betalingsmur som kan lukkes): «SAVE 70 %» på årsplan og en karusell med premium-funksjoner. Lukker man den, kommer et eget tilbud om «One Week Free Trial».
7. Legg til første plante (se B).
- Totalt beskrevet som 8, 9 eller 21 steg avhengig av kilde. Pratt-kritikken påpeker at det ikke finnes noen fremdriftsindikator, at radioknapper brukes der man kan velge flere, og at det er en «skip»-knapp på slutten.

#### B. Legge til plante (søk eller skann) ✅/🟡
Kilder: screensdesign, Pratt, Charger Account, Southwest Shadow 2021, support-changelog
- Finn planten via **søk** eller **fotoskanning** (gjenkjenning).
- Plantesiden viser pleieinfo i kategorier. Bunnlinjen har knappene **«Add plant»** (venstre) og **«Buy Plant»**.
- Spørsmål ved tillegging (rekkefølge ifølge screensdesign):
  1. **Site/rom**: et rutenett med innendørs- og utendørsvalg, eller eget rom
  2. **Lysnivå**, med valget «Measure using light meter» (premium)
  3. **Avstand til vindu**, med valgfritt **vekstlys** (grow light)
  4. **Aktive timer** for vekstlys (glidebryter, standard 14 timer) 🟡
  5. **Sist ompottet** (dato), ev. «nylig ompottet»
  6. **Pottemateriale** (med forklaring på hvordan materialet påvirker vanning, og advarsel om drenering)
  7. **Pottestørrelse og drenering** (hull eller ikke)
  8. **Plantestørrelse**
  9. **Nær aircondition eller varmeovn?**
  10. **Sist vannet** (lagt til i v2.2.0 for å synke med brukerens egen rutine)
  11. **Gjødslingspreferanse** (flytende gjødsel eller gjødselpinner med langsom frigjøring, se F)
  12. **Foto** (kamera eller galleri); stjernemerket foto blir forsidebilde
  13. **Navn** («Not now»/«Next»). Appen foreslår morsomme navn ifølge Reddit, men det kan gjelde Greg-appen ❓
- Bekreftelse: lasteskjerm og en modal med plantens nye pleieplan og knappen «Go to plant».
- Jordtype legges inn i planteinnstillingene. Changelog 2.6.4: «distance to window, soil type, pot size» som ekstra detaljer.
- Hjemskjermen viser «Plant info 59 % completed», en oppfordring til å fylle ut profilen helt.

#### C. Sites (rom/plasseringer) ✅
Kilder: [How do I edit a site?](https://support.getplanta.com/how-do-i-edit-a-site/), [Move plant](https://support.getplanta.com/how-do-i-move-a-plant-to-a-different-site/), Gizmodo 2020
- Plantene grupperes etter **site** (rom eller plassering). Det kan være flere sites i samme rom.
- Innstillinger per site: **navn, lys, fuktighet (tørr/normal/høy), trekk (draft)** og **tak (roof, kun utendørs)**. Premium har i tillegg **dag/natt-temperatur** (Reddit 2026).
- Innendørs og utendørs er valgt ved opprettelse (rutenett med site-typer).
- Opprettes via «+» på To-do → «Add site». Redigeres via site → Settings øverst til høyre.
- Flytte plante: My Plants → plante → tannhjul → «Room / Site» → velg eller lag ny med «+».
- **Bulk-oppgaver per site**, f.eks. «merk alle som vannet» (v2.5.0).
- Spesielle «sites»: **Wishlist** og **Graveyard** (døde planter) ligger nederst i Sites-lista ([Plant Wishlist](https://support.getplanta.com/plant-wishlist/)). Plantemenyen har «move to graveyard», «gift a plant» og «delete».
- Brukerønsker: under-sites (rom per hus) og lyssoner innen ett rom.
- Gizmodo (2020) skrev at det var gratis å legge inn **lys og vindusretning (orientation)** per rom. Nyere kilder nevner ikke vindusretning, så det kan være fjernet eller erstattet av lysnivå ❓.

#### D. To-do / oppgaveliste (hjemskjerm) ✅
Kilder: changelog, Pratt, screensdesign, Google Play-svar 2026
- Hilsen og **dagens oppgaver** øverst, oppgavekort (vann, tåkesprøyt, gjødsle…), en karusell med kort som scroller automatisk, og værstatistikk.
- **Forsinkede oppgaver** merkes med antall dager for sent (v2.3).
- **Hoppe over flere oppgaver samtidig** (v2.3).
- Filter og sortering, f.eks. bare ufullførte. Filteret «Show completed tasks» kan slås av.
- **«Upcoming»-fane** for kommende oppgaver. Ifølge Reddit 2025 viser den også premium-oppgaver for gratisbrukere.
- Grønn **«+»**-knapp: legg til oppgave på en plante («Add task to a plant»), legg til site, legg til plante, foto og lignende.
- **«Complete early»**: å fullføre før tiden gir en Ja/Nei-dialog om jorden var tørr (se §2.4).
- Mangler **angre** etter at en oppgave er markert som fullført (Pratt-kritikk, JustUseApp-klager).
- Tilbakedatering: åpne fullført oppgave → «Add details» → endre dato ([Change scheduled dates](https://support.getplanta.com/change-scheduled-dates/)).
- **Innboks** med meldinger om at pleieplanen er justert (screensdesign).

#### E. Pleieplan og oppgavetyper ✅
Kilder: [App Store](https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781), [Google Play](https://play.google.com/store/apps/details?id=com.stromming.planta), [What else than watering…](https://getplanta.com/article/what-else-than-watering-do-my-plants-need)

| Oppgavetype | Beskrivelse | Gratis/Premium |
|---|---|---|
| Vanning | Individuelt intervall per plante (se §2) | Gratis |
| Gjødsling | Standard er flytende gjødsel i vannet. **En gjødsling teller som en vanning**, og omtrent annenhver vanning erstattes av gjødsling. Alternativ: gjødselpinner med langsom frigjøring (bare ett slikt alternativ, «3-month stick») | Premium |
| Ompotting | Frekvens beregnes ut fra plantens **alder og type** (de fleste ca. 1 gang/år, gamle eller store opptil 5 år, kaktus sjeldnere). Guide til jord og ompotting | Premium |
| Tåkesprøyting | Påminnelser som kan slås av (My Plants → tannhjul → Plant care → «Remind to mist») | Premium |
| Beskjæring | Fire varianter: fjerne blomster på bladplanter (f.eks. grønnsaker), deadheading i vekstsesong, «deadwooding» ca. 1 gang/år, fjerne tomatskudd (valgfritt) | Premium |
| Rengjøring | Tørke støv av blader (viktigst om vinteren). Ingen intervall oppgitt | Premium |
| Overvintring | Utendørs potteplanter: to typer (eviggrønne trenger lyst og kjølig sted med litt vann; løvfellende trenger kjølig og frostfritt sted, mørkt er greit) | Premium |
| Bytte vann | For stiklinger i vann: sett jordtype til «water» | ⬜ |
| Rotering | **Ikke funnet** i noen kilde | ⬜ |
| Flytt til bedre sted | Nevnt som varsel i 2022 (oncomp.com). Appen sier også fra om at en plante står «for nær vinduet» (Reddit 2026) | 🟡 Premium |
| Egne oppgaver («add custom task») | Kan legges til samme dag fra plantesiden. Egne gjentakende oppgaver var «planlagt» i 2023 | ❓ |
| Progresjonsoppdatering (foto) | Påminnelser om å ta progresjonsbilder, som kan slås av under My Plants → Settings → Profile | ✅ |

#### F. Påminnelser og varsler ✅
- Push-varsler for oppgaver. Tidspunkt velges i appen (My Plants → tannhjul → Notifications) ([support](https://support.getplanta.com/im-not-getting-notifications-task-reminders/)).
- Egne brytere for generelt, pleiepåminnelser og «sitter alerts» (Care Share), med tidsvelgere (screensdesign).
- Badge-tallet på ikonet blir stående til oppgaven er krysset av. ADHD-brukere roser dette (Reddit r/adhdwomen 2025).
- Kritikk: tekstene er vage («Your plant is waiting») i stedet for «Vann ZZ-planten i dag» (Pratt 2025). Klager på markedsførings-push (søkeoppsummering). Mange varsler med mange planter.
- Vanningspåminnelser **kan ikke slås helt av** for en plante, bare settes til et eget intervall (Planta-svar på Google Play, sept. 2026).

#### G. Snooze, hopp over og fullfør tidlig ✅/🟡
- **Snooze** er gratis. Planta skriver: «If the soil is wet, snooze this action, and the app will remind you again in **2 days**» ([getplanta.com watering-artikkel](https://getplanta.com/mobile/article/watering/medium?language=en); også Gizmodo og wisc.edu).
- Snoozede oppgaver vises i plantens historikk (v2.3).
- **Hopp over** («skip») finnes, også for flere samtidig.
- Ved hopp over gir valget **«soil is wet»** gratisbrukere en popup om at planten kan være syk, med tilbud om å kjøpe Dr. Planta (Reddit 2026) 🟡.
- **Fullfør tidlig**: appen spør om jorden var tørr (Ja/Nei), og ved «Ja» justeres fremtidige påminnelser (screensdesign) 🟡.
- Eldre klage (2020–2021): planen justeres ikke selv om man snoozer gjentatte ganger. Planta svarte i 2021 at selvlærende algoritme var et fremtidig mål. Nyere kilder (screensdesign, Reddit 2026) antyder at en viss læring nå finnes ❓.

#### H. Egendefinert pleie (Custom care) ✅
- My Plants → plante → tannhjul → **«Custom care»** → slå på «use custom schedule» → velg antall dager ([support](https://support.getplanta.com/how-do-i-create-a-custom-care-schedule-for-a-plant/)).
- Dokumentert for vanning. Gjødslingsmetode kan endres under «Fertilizer». Hjelpesiden sier ikke om tåkesprøyting og annet kan ha egendefinert intervall.
- Klage (jan. 2025): man kan ikke redigere plantens pleiebehov (f.eks. rengjøringsfrekvens).

#### I. Plantegjenkjenning (Identify) ✅ Premium
- Ta bilde og trykk på grønn hake («photo scan»). Planten identifiseres, og man får en pleieplan.
- Butikkteksten sier den kjenner igjen blomster, trær, urter, sukkulenter og stueplanter.
- Brukerklager: dårlig på Hoya og andre samlerplanter (Reddit 2025). Feilidentifiserte 3 av 5 planter (Google Play 2026). Tidligere kunne man ikke endre planteart etter å ha lagt til planten, men det er nå mulig ([How do I change the type…](https://support.getplanta.com/how-do-i-change-the-type-of-one-of-my-plants/)).
- **Quick Add (mars 2026, iOS først):** én skanning av hjemmet eller hagen gjenkjenner art, lys, pottetype, drenering, jord og plantehelse, og legger hver plante inn med tilpassede innstillinger. Baseres på «7 års brukerdata» og «100+ variabler» ([perishablenews](https://perishablenews.com/floral/planta-launches-unparalleled-quick-add-tool-that-identifies-complete-growing-environment/), [lgrmag](https://lgrmag.com/news/planta-releases-upgraded-plant-id-tool/), [landscapemanagement](https://www.landscapemanagement.net/planta-debuts-upgraded-ai-plant-id-tool/)). Påstandene kommer fra selskapet og er ikke uavhengig testet.

#### J. Plantedatabase og søk ✅
- Søkbar database med filtre for **lys, vanskelighetsgrad og giftighet** (screensdesign). En eldre klage (2019) gjaldt manglende pet-safe-filter, så filtrene er trolig lagt til senere.
- Butikkteksten oppgir «40 million plants in our database», men det er trolig antall brukerplanter og ikke antall arter ❓. Antall arter er ⬜ ukjent.
- Plantesiden viser vitenskapelig navn, livsstil, størrelse og kategorier: vann, flytende gjødsel, fuktighet, rengjøring og giftighet (Southwest Shadow 2021). Den har også guider om vann, lys, gjødsel, jord, problemer og skadedyr (screensdesign).
- Mangler planten, kan man bruke **«Suggest plant to be added»**. Plantas eksperter verifiserer forslaget, og brukeren varsles når planten er lagt til ([support](https://support.getplanta.com/how-do-i-request-a-plant-to-be-added-to-the-database/)). Brukere kan ikke lage egne planter selv. Det er et vanlig ønske.
- Klager: noe feil pleieinfo, mangler arter (ville, utendørs, sukkulenter), og alle planter fikk samme «all purpose fertilizer»-råd (2020).

#### K. Dr. Planta (diagnose) ✅ Premium
- Finnes via **stetoskop-ikonet i bunnmenyen** → «diagnose a plant» ([support](https://support.getplanta.com/how-can-i-find-dr-planta/)).
- Flyt (screensdesign): kameraveiledning for **helbilde og nærbilde**, deretter oppfølgingsspørsmål (skadedyr som snegler, larver og trips; gjødsling; tørrhet), så AI-analyse og resultat. Eksempel: «overwatered» med et «60 % accuracy»-merke og alternative diagnoser. Til slutt **behandlingsplan** steg for steg.
- **«Plant Hospital»**: en egen oversikt over syke planter som trenger ekstra oppfølging (changelog v2.1.0).
- **«Contact the Experts»**: Plantas egne planteeksperter ser på vanskelige tilfeller.
- Eldre kritikk (2021): bare forhåndsdefinerte valg og ingen fritekst. Det er nå AI-fotobasert.
- Brukere sier at diagnosen ofte er unøyaktig (Reddit 2025, App Store NO 2025).

#### L. Lysmåler (Light meter) ✅ Premium
- Bruker **kameraet** til å måle lys, med en bruksveiledning (screensdesign). Hjelper med å velge rom og plassering.
- Kan startes fra site-oppsett og når man legger til plante («Measure using light meter»).
- Tekniske detaljer (lux, kalibrering) er ⬜ ukjent.
- Brukere påpeker at det finnes mange gratis lysmåler-apper.

#### M. Plantejournal, foto, notater og historikk ✅
- Legg til foto: «+» → «Add task to a plant» → velg plante → Photo → ta eller velg bilde → stjernemerk det for å gjøre det til forsidebilde ([support](https://support.getplanta.com/how-can-i-add-photos-of-my-plants/)).
- **Historikk-fane** per plante med filtre: alle, vannet/gjødslet, tåkesprøytet, stjernemerkede bilder, notater og sykdomsrapporter (screensdesign). Snoozede oppgaver logges også.
- Progresjonsoppdateringer med bilder: brukere elsker å scrolle tilbake og se veksten.
- **Vann- og gjødselsporing** (v2.1.0).
- Ønsker: logge sprøyting mot skadedyr, egne loggtyper, lagre bilder til kamerarullen, og redigere plantens alder.

#### N. Vær, utendørsplanter og frost ✅
- Posisjon brukes til vær fra «+47 000 live værstasjoner» ([support](https://support.getplanta.com/how-does-planta-use-weather-data-to-give-accurate-care-advice/)).
- Vær og temperatur påvirker vanningsplanen, med varsler om **hetebølge**, **frost** og **regn ved utendørs-sites** (med mulighet til å merke hele siten som vannet). Changelog 2.4.0 nevner også **storm, kraftig regn og lite sol**. Varslene er premium.
- Appen støtter også planter i bakken, ikke bare potter ([support, feb. 2024](https://support.getplanta.com/does-planta-work-for-in-ground-plants-too/)).
- Utendørs-sites har innstillingen «roof» (under tak eller ikke), som trolig styrer om regn teller.

#### O. Vinterdvale og sesong ✅ (automatisk)
- Det finnes ingen egen «vintermodus»-bryter i noen kilde ⬜. Sesong, dagslengde og måned justerer intervallene automatisk, og planten antas å gå i «dormant/survival state» om vinteren med mindre vann og gjødsel ([wateringalgorithm](https://getplanta.com/article/articles/wateringalgorithm)).
- Overvintringsoppgave finnes for utendørs potteplanter (premium).

#### P. Ferie ⬜ (ingen egen modus)
- **Ingen ferie-modus** er funnet. Plantas egen guide sier: sjekk «Upcoming»-fanen for oppgaver mens du er borte, og bruk **Care Share** (inviter noen) ([vacationguide](https://getplanta.com/article/vacationguide)). Ferie-modus er et uttrykt brukerønske (JustUseApp).

#### Q. Deling: Care Share, familie og plantepasser ✅ Premium
- Kun premium kan **invitere «family» og «plant sitters»** ([support](https://support.getplanta.com/can-i-share-my-account-and-plants-with-someone-else-like-a-family-member-or-friend/)).
  - **Family**: full tilgang til alle planter og sites, og kan legge til, fjerne og redigere.
  - **Plant sitter**: kan bare krysse av oppgaver, ikke endre, legge til eller fjerne planter.
- Fullførte oppgaver vises i sanntid. Appen viser en advarsel før man deler (screensdesign).
- Alternativ (gratis): logg inn med samme e-post på flere enheter via en magisk innloggingslenke. Fungerer ikke med Apple-innlogging.
- App Store viser en «12-month family plan» (screensdesign) 🟡.
- Maks antall inviterte er ⬜ ukjent.

#### R. Community ✅ (gratis/premium ukjent)
- Feeds og grupper der man kan stille spørsmål. Innlegg kan **tagge egne planter**, slik at andre ser vanningsplan og forhold ([social.plus case](https://www.social.plus/customer-story/planta)). Community-varsler var buggy i 2023 (fikset i 3.36).

#### S. Planta Market og «Buy Plant» 🟡
- Butikk i appen med tilbud tilpasset planter, posisjon og ferdighetsnivå (App Store-tekst, ifølge søk). Knappen «Buy Plant» står på plantesiden (Pratt). Reddit nevner «market».

#### T. Artikler og guider ✅
- Artikler på getplanta.com/article/… og i appen (getplanta.com/mobile/article/…): vanningsmetoder (vanning fra toppen, bunnvanning, vannbad), jordsjekk, ferie, vinter og liknende.
- «Step-by-step guides» for sesong og ompotting var premium ifølge iMore (2023).
- «Planta Pro tips» er ikke funnet som eget begrep ⬜.

#### U. Innstillinger og diverse ✅/🟡
- Tema (System/Lys/Mørk), enheter (metrisk/imperial; en klage fra 2022 om at det bare fantes Fahrenheit og tommer er løst), posisjon, beta-tester-bryter, konto, premium-status og sletting av konto (screensdesign).
- Hjelpesenter, chat i appen med **«Planta Bot»**, kundeservice «365 dager i året», tilbakemeldingsskjema og churn-undersøkelse ved avslag på betalingsmur.
- «Gift a plant»: overføre en plante til en annen bruker 🟡.
- Formering (propagation): **ikke støttet** som egen funksjon ([support](https://support.getplanta.com/does-planta-have-support-for-propagation/)). Løsningen er egendefinert plan, eller jordtype «water» for stiklinger i vann.

#### V. Widgets, eksport, Apple Watch og kalender ⬜
- Ingen kilder bekrefter **widgets**, **dataeksport**, **Apple Watch** eller **kalenderintegrasjon**. Kalendervisning er et brukerønske.

---

## 2. Hvordan pleieplanen beregnes

### 2.1 Offisielle inputs ✅
Kilder: [About Planta's watering schedule (support)](https://support.getplanta.com/about-plantas-watering-schedule/), [How does Planta know when my plant needs water?](https://getplanta.com/article/how-does-planta-know-when-my-plant-needs-water), [About Plantas algorithms](https://getplanta.com/article/articles/wateringalgorithm)

Planta oppgir «over 30 parametre» (getplanta.com) og nå «100+ variabler» (pressemelding 2026). Disse er dokumentert:

| # | Input | Retning (effekt på vanningsfrekvens) | Hvor settes det |
|---|---|---|---|
| 1 | **Planteart** (grunnlaget for algoritmen, inkl. hardførhetssone) | Ørkenplante → sjeldnere, tropisk → oftere | Valg av art |
| 2 | **Posisjon/lokalt klima** | Klimaavhengig | GPS/posisjon |
| 3 | **Årstid/måned** | Kaldt halvår → sjeldnere (dvale) | Automatisk |
| 4 | **Live vær + prognose** (hete, regn, frost, lite lys, vind) | Hetebølge → oftere (ute og i solrike innerom) | Automatisk, hentes flere ganger per dag |
| 5 | **Temperatur i site** (normal 18–24 °C) | Varmere → oftere, kaldere → sjeldnere | Site (dag/natt-temp er premium ifølge Reddit) |
| 6 | **Dagslengde** | Mer lys → oftere | Automatisk |
| 7 | **Pottemateriale** (terrakotta er porøs, plast og glasert keramikk/glass holder på fukt) | Porøs → oftere | Plante |
| 8 | **Drenering** (hull/ikke) | Uten hull → **sjeldnere** (redusert risiko for overvanning) | Plante |
| 9 | **Pottestørrelse** | Mindre potte → oftere | Plante |
| 10 | **Jordtype** | Godt drenerende jord → oftere | Plante |
| 11 | **Fuktighet i site** (tørr/normal/høy) | Tørr luft → oftere | Site |
| 12 | **Lysforhold i site + avstand til vindu**, sett opp mot plantens foretrukne lys | Mer lys enn foretrukket → oftere, mindre → sjeldnere | Site + plante |
| 13 | **Vekstlys** (per plante, aktive timer) | Mer lys → oftere | Plante (premium) |
| 14 | **Nær varmeovn/AC** | Over radiator → tørker raskere → oftere. Nær AC slås utetemperaturstyring av | Plante |
| 15 | **Ekstra profilinfo** (f.eks. plantestørrelse) | «Mer nøyaktig plan» | Plante |

Andre inputs som påvirker planen indirekte:
- **Sist vannet** (startpunkt for planen)
- **Sist ompottet** og **plantens alder/type**, som styrer ompottingsfrekvensen
- **Gjødseltype** (flytende gjødsel erstatter annenhver vanning)
- **Trekk** og **tak** (site)

Planta publiserer ingen numeriske formler eller intervaller. Eneste konkrete eksempel: en sukkulent fikk vanning hver **32. dag** (Charger Account 2022), og en monstera hver 9. dag (anmelder).

### 2.2 Justering over tid
- ✅ **Sesong og vær**: kontinuerlig og automatisk (se over).
- 🟡 **Tilbakemelding fra brukeren**:
  - «Complete early» → «Var jorden tørr? Ja/Nei» → ved «Ja» justeres fremtidige påminnelser, og en popup bekrefter at planen er oppdatert (screensdesign).
  - Kort med «**17 % watering increase**» og knappen «**Reset to original**», pluss innboksmelding om justert plan (screensdesign). Planen justeres altså prosentvis, og brukeren kan nullstille.
  - Reddit 2026 (bruker med over 150 planter): appen «lærer av input når du markerer vannet eller hoppet over». Hvis du markerer «vannet» ekstra (f.eks. etter en dusj), tror appen at planten tørker fortere og øker frekvensen. Uten premium-funksjonene (vekstlys, ompottet, rengjort) kan intervallene drive. Brukeren så 18 dager i stedet for 6–8.
  - ❓ Planta svarte i 2021 at selvlærende planer var et fremtidig mål. Ingen offisiell kilde beskriver læringsalgoritmen.
- ✅ **Snooze** gir en ny påminnelse om 2 dager. Det er uklart om det endrer neste intervall.
- ✅ **Ompotting** markert som utført oppdaterer jord og potte. Registrering er premium. Å endre potte og jord manuelt i profilen gir «ikke samme effekt» (Reddit 2026).
- ✅ **Egendefinert intervall** overstyrer algoritmen helt.

### 2.3 Vanlig kritikk av algoritmen
- Overvanning, spesielt av sukkulenter (Google Play 2026, Reddit 2023, kimola-oppsummering).
- For sjelden vanning i tørt klima (Phoenix, Colorado, Utah) og for ofte på våren i landlige strøk.
- Tok tidligere ikke hensyn til plantestørrelse (det spørres om nå).
- Vekstlys kan bare registreres som tid, ikke som styrke eller avstand (jan. 2025).
- Alle planter startet tidligere på installasjonsdagen. Feltet «sist vannet» ble lagt til i v2.2.
- Feil romtemperatur antas.

---

## 3. Premium: pris, prøveperiode og begrensninger

### 3.1 Priser
| Region | 1 mnd | 3 mnd | 12 mnd | Kilde |
|---|---|---|---|---|
| **Norge (App Store)** | 85 kr / 109 kr | 185 kr / 229 kr | 209 / 369 / 395 / 409 / **479 kr** | [App Store NO](https://apps.apple.com/no/app/planta/id1410126781) (hentet 2026-10) |
| UK (beskrivelse) | £7,49 | £16,49 | £32,99 | App Store NO/AE |
| USA (App Store) | $7,99 (også $9,99) | $17,99 (også $19,99) | $35,99 / $39,99 / $44,99 / $45,99 / $47,99 | App Store US; apppricinglab |
| USA, eldre omtaler | $7,99 | $17,99 | $35,99 | iMore 2023, Gizmodo 2020, Southwest Shadow 2021 |

- Det finnes mange prisvarianter for samme periode, trolig prisforsøk (A/B), introduksjonstilbud og familieplan. Reddit (2022) lurte på det samme. Hvilken NOK-pris som er standard i dag er ❓ ukjent. 479 kr/år er trolig fullpris, siden betalingsmuren viser «SAVE 70 %».
- Abonnementet betales forskuddsvis for hele perioden og fornyes automatisk ([support](https://support.getplanta.com/how-are-subscriptions-billed/)). Man kan ikke bytte plan direkte, men må la det gamle løpe ut først.
- «12-month family plan» finnes i App Store-bekreftelsen (screensdesign) 🟡.

### 3.2 Prøveperiode ❓
- Hjelpesiden nevner bare «limited free access», ingen tidsbegrenset prøveperiode.
- Andre kilder: «One Week Free Trial» etter lukket betalingsmur (screensdesign), «7-day free trial» (Google Play-anmeldelse feb. 2026) og «**3-day trial**» før årsabonnementet på $39,99 trekkes (Reddit apr. 2026). App Store viser «Free Trial» på en 12-månedersplan.
- Før 2021 fantes ingen prøveperiode (Reddit 2020/2021, App Store NO-anmeldelse 2022).
- Konklusjon: prøveperioden varierer mellom 3 og 7 dager og er knyttet til årsplanen.

### 3.3 Hva gratisversjonen begrenser (samlet)
- ✅ Ingen grense på antall planter eller sites. Ingen tidsgrense.
- ✅ Bare **vanning** har pleieplan og påminnelser. Gjødsling, ompotting, beskjæring, rengjøring, tåkesprøyting og overvintring er låst.
- ✅ Gjenkjenning, Dr. Planta, lysmåler og anbefalinger er låst.
- ✅ Care Share (invitasjoner) og værvarsler er låst.
- 🟡 Vekstlys, registrering av ompotting og rengjøring, og dag/natt-temperatur per rom er låst. Det gjør gratisplanen **mindre presis over tid** (Reddit 2026).
- 🟡 Gjentatte premium-oppfordringer på hjemskjerm og plantesider, og Dr. Planta-oppsalg ved «soil is wet».
- ❓ Om identifisering har en gratis månedskvote.

---

## 4. Brukeranmeldelser: hva de liker, klager på og ønsker seg

### 4.1 Det brukerne elsker ✅
- **Påminnelser og avkrysning**: holder styr på mange planter (20–150+). Badge og avkrysning motiverer, særlig for ADHD-brukere.
- **Pleieplan per plante** tilpasset potte, lys, jord og størrelse, og **snooze/skip**.
- **Progresjonsbilder og historikk**: «gøy å scrolle tilbake».
- **Rom og lys-oppsettet** for å plassere planter riktig (Gizmodo).
- **Pent, rent og enkelt UI** (Charger Account, tropicallylemony).
- **Plantegjenkjenning** («veldig spesifikk», men se kritikk), **Dr. Planta** «har reddet noen planter».
- God kundeservice. Refusjon er gitt i flere tilfeller.
- Norsk språk finnes.

### 4.2 Vanligste klager ✅
1. **Pris og betalingsmur**: «useless without subscription» ut over vanning. Mange vil ha **engangskjøp** (flere Reddit-tråder 2021).
2. **Unøyaktig vanningsplan**: overvanning (sukkulenter), for sjelden i tørt klima, lite læring fra snooze.
3. **Gjenkjenning og diagnose er unøyaktige** (Hoya, feil art, «60 % accuracy»).
4. **Mangler fleksibilitet**: kan ikke redigere pleiebehov, angre fullførte oppgaver, slå av vanning helt, lage egne planter eller egne gjentakende oppgaver. Bare én type gjødselpinne.
5. **Abonnement og fakturering**: automatisk fornyelse etter kort prøveperiode, oppsigelsesflyt som ikke virket, mange forvirrende prispunkter.
6. **Feil i pleieinfo og manglende arter**. Norske brukere klager på orddelingsfeil i oversettelsen og upresise værvarsler (App Store NO).
7. **Bugs**: vanskelig å krysse av oppgaver etter oppdatering, treg lagring av bilder, tastaturfeil.
8. **«Bloated»**: for mye (community, market, oppsalg) for dem som bare vil ha vanningslogg.
9. Reddit-kultur: mange mener man ikke bør vanne etter timeplan og anbefaler fuktmåler og fingertest. Appen brukes da som logg og påminnelse om å *sjekke*.

### 4.3 Vanligste ønsker ✅
- Selvlærende eller adaptiv plan basert på «jorden var våt/tørr»
- **Ferie-modus**
- **Angre** og redigering av fullførte oppgaver, tilbakedatering
- **Egne oppgaver** med valgfritt intervall (f.eks. skadedyrsprøyting, rotering)
- **Egne planter** og egendefinerte arter
- **Støtte for vekstlys** med styrke og avstand
- Flere gjødseltyper og bedre jordråd
- **Formering og stiklinger**
- **Lyssoner** og under-rom
- **Kalendervisning**, eksport og lagring av bilder
- Mer spesifikke varseltekster med plantenavn, ev. alarmlyd
- Fritekst i diagnose og logging av plantetilstand
- Billigere eller engangskjøp

### Kilder for anmeldelser
- [Google Play](https://play.google.com/store/apps/details?id=com.stromming.planta&hl=en_US) (anmeldelser feb.–sept. 2026)
- [App Store US, alle anmeldelser](https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781?see-all=reviews) (2019–2025)
- [App Store NO](https://apps.apple.com/no/app/planta/id1410126781)
- [JustUseApp-aggregat](https://justuseapp.com/en/app/1410126781/planta-keep-your-plants-alive/reviews)
- Reddit:
  - [r/IndoorGarden 2026, gratis etter et år med premium](https://reddit.com/r/IndoorGarden/comments/1sfhwvv/my_opinion_on_planta_apps_free_version_and_the/)
  - [r/IndoorPlants 2025](https://reddit.com/r/IndoorPlants/comments/1l7qb5q/is_the_planta_app_subscription_worth_it/)
  - [r/plants 2025](https://reddit.com/r/plants/comments/1j7y66v/suggestions_for_plant_apps/)
  - [r/houseplants 2020](https://reddit.com/r/houseplants/comments/jn6dby/has_anyone_used_the_premium_version_of_planta_app/)
  - [r/houseplants 2021](https://reddit.com/r/houseplants/comments/mxyta8/planta_premium/)
  - [r/plants 2023](https://reddit.com/r/plants/comments/119sdn3/thinking_of_getting_a_planta_subscription_thoughts/)
  - [r/adhdwomen 2025](https://reddit.com/r/adhdwomen/comments/1n9w64o/big_shoutout_to_the_planta_app/)
  - [r/houseplants 2022, vekstlys](https://reddit.com/r/houseplants/comments/yg2cgc/is_there_a_plant_app_that_accounts_for_using/)
- [iMore 2023](https://www.imore.com/apps/planta-is-a-pricey-but-detailed-houseplant-care-iphone-app-for-indoor-gardeners), [Gizmodo 2020](https://gizmodo.com/this-app-is-keeping-my-plants-alive-no-thanks-to-me-1844535855), [tropicallylemony 2023](https://tropicallylemony.wordpress.com/2023/12/02/plant-care-apps-yea-or-nay/), [oncomp 2022](https://oncomp.com/2022/01/p/)

---

## 5. Navigasjon og skjermstruktur

Bunnmenyens nøyaktige fanenavn er **ikke dokumentert i én samlet kilde** ❓. Ut fra hjelpesider og anmeldelser er dette den sannsynlige strukturen:

| Fane/skjerm | Innhold | Sikkerhet |
|---|---|---|
| **To-do / hjem** («Today's tasks») | Dagens og forsinkede oppgaver, en **Upcoming**-del, filter og sortering, «+»-knapp, værstatus, innboks | ✅ (support nevner «main to-do page», «Upcoming») |
| **My Plants** | Liste over planter og **Sites** (inkl. Wishlist og Graveyard). Tannhjul øverst til høyre gir globale innstillinger (Notifications, Account, Profile, Plant care) | ✅ (support refererer til «My Plants tab» og gear) |
| **Søk / Discover / Find plant** | Plantesøk, skanning (identify), artikler og guider | 🟡 (support: «search tab»; anmeldelse: «Discover») |
| **Dr. Planta** (stetoskop-ikon) | Diagnose og Plant Hospital | ✅ (support) |
| **Community** | Feed og grupper | 🟡 (det er uklart om dette er egen fane) |

**Hovedskjermer:**
- Onboarding-quiz og betalingsmur
- To-do
- Plantedetalj med faner: pleieinfo, plan, **historikk** (filtre), bilder og notater, samt innstillinger (navn, plan/Custom care, gjødsel, lys, potte, jord, rom/site, vekstlys, varme/AC)
- Site-detalj (planter i rommet, bulk-oppgaver, site-innstillinger)
- Legg til plante (søk/skann og veiviser)
- Dr. Planta-flyt
- Lysmåler (kamera)
- Planteprofil i databasen (Add plant / Buy plant / ♡ wishlist)
- Innstillinger: varsler, tema, enheter, posisjon, konto og premium, hjelp og Planta Bot
- Care Share-invitasjon

Se også `02-planta-skjermbilder.md` i samme mappe for skjermbilde-analyse hvis den finnes.

---

## 6. Konsekvenser for egen app (kort)
- **Kjernen som gir verdi** er pleieplanen per plante: art + site (lys, fuktighet, temperatur, trekk) + potte (materiale, størrelse, drenering) + jord + avstand til vindu + vekstlys + varmekilde + sesong/vær. Den bør oppdateres med tilbakemeldinger («var jorden tørr/våt?») og ha en synlig «reset»-knapp.
- Det Planta låser og brukerne savner mest: alle oppgavetyper (gjødsel, ompotting, rengjøring, tåkesprøyting, beskjæring), vekstlys, registrering av ompotting, Care Share, værvarsler og lysmåler.
- Lavthengende frukter Planta mangler: ferie-modus, angre, egne planter og arter, egne gjentakende oppgaver (rotering!), formering, kalender og eksport, widgets, bedre varseltekster, fritekstnotater i diagnosen og flere gjødseltyper.

---

## 7. Viktigste kilder (offisielle)
- https://getplanta.com/
- https://support.getplanta.com/ (kategoriene using-planta, plant-care, account-and-profile, managing-my-subscription-and-billing)
- https://support.getplanta.com/about-plantas-watering-schedule/
- https://support.getplanta.com/do-planta-offer-a-free-trial-of-premium/
- https://support.getplanta.com/whats-new-in-this-version/ (changelog, sist oppdatert 07.08.2024)
- https://support.getplanta.com/how-does-planta-use-weather-data-to-give-accurate-care-advice/
- https://support.getplanta.com/can-i-share-my-account-and-plants-with-someone-else-like-a-family-member-or-friend/
- https://getplanta.com/article/how-does-planta-know-when-my-plant-needs-water
- https://getplanta.com/article/articles/wateringalgorithm
- https://getplanta.com/article/what-else-than-watering-do-my-plants-need
- https://getplanta.com/article/vacationguide
- https://apps.apple.com/no/app/planta/id1410126781
- https://play.google.com/store/apps/details?id=com.stromming.planta
- UI-gjennomganger: https://screensdesign.com/apps/planta-plant-garden-care/ , https://screensdesign.com/showcase/planta-plant-garden-care , https://ixd.prattsi.org/2025/09/design-critique-planta-ios-app/
