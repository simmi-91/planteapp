# Oppsummering

## Planta
- **Gratis** er bare vanningspåminnelser, utsett og hopp over, foto og notater. Antall planter og rom er ubegrenset.
- **Premium** (ca. 85–109 kr/mnd eller 209–479 kr/år) låser alt annet: gjødsling og andre oppgaver, gjenkjenning, Dr. Planta, lysmåler, værvarsler og deling med familie.
- Den «smarte» planen bruker art, lys, avstand til vindu, potte (materiale, størrelse, drenering), jord, temperatur, fuktighet, vekstlys, sesong og vær. **Ingen formler er publisert.**
- Planen justeres når du svarer «Var jorden tørr?» (f.eks. «+17 %», med en nullstill-knapp). Utsett gir ny påminnelse om 2 dager.
- **Brukerne liker:** påminnelser og avkrysning, fotologg og et rolig grønt design.
- **Brukerne klager på:** betalingsmur, overvanning, feil gjenkjenning og at det ikke går an å angre eller lage egne oppgaver.
- **Planta mangler:** ferie-modus, angre, egne oppgaver, rotering, kalender og eksport.

## Din v1
- **Har allerede mye Planta tar betalt for, og mer:** alle oppgavetyper, diagnose med chat, gjødselregister, vannkanne-modus, potter med flere planter, ferie, samle oppgaver, journal og utendørs/grønnsaker.
- **Mangler:** push-varsler, plantedatabase, lysmåler, innlogging og læring av «var jorden tørr?».
- **Hvorfor den lagger** (sjekket):
  1. Bildene er 12 MP og vises som små miniatyrer.
  2. Lokalt kjører den i utviklingsmodus (`next dev`). Serveren kjører prod, så der er det nummer 1 og 3 som teller.
  3. Hver avkryssing venter på flere serverkall, og hvert kall skriver hele JSON-filer på nytt.
- Nummer 1 og 2 kan fikses raskt også i v1.
- Tallene for v1 i dokumentene kommer fra lokale dev-data, ikke fra serveren.

## v2: valgt
- **Stakk:** Vite + React (PWA) · Hono · **MySQL** (Drizzle) · `web-push`, i én prosess.
- **Innlogging:** Google. Alle data knyttes til brukeren din.
- **Drift:** utvikles lokalt, deployes via GitHub Actions ved push til domenet ditt (samme mønster som v1).
- **AI:** Gemini (gratis), kalt fra serveren bak innlogging.
- **Import:** live-data fra `/var/www/planteapp/data/` på serveren. **Ikke** de lokale dev-dataene.

## Anbefaling for v2
- **Push:** Web Push på Android når appen er installert som PWA. Krever HTTPS på domenet. Serveren sender én samlet push per dag med knappene «Vannet ✓» og «Utsett».
- **Gratis data:** Pl@ntNet for gjenkjenning (500 per dag), og Artsdatabanken og Wikidata for navn. Pleiedata finnes ikke åpent, så lag en egen tabell med 100–200 arter.
- **Lysmåler:** med kameraet og fire kategorier, ikke presise lux-tall.
- **Rekkefølge:** fundament (MySQL, Google-innlogging, miniatyrer, deploy) → I dag og avkrysning → push → smart plan → v1-funksjonene → AI og lysmåler → import av v1-data.

## Dokumenter
- `planta-kartlegging.md`: hoveddokumentet (ca. 15 min lesing)
- `planteapp-v1-funksjoner.md`: v1-funksjonene med ta med / vurder / dropp
- `design-hendelser-og-logg.md`: forslag til enklere logg, milepæler som endrer planen, og venstre/høyrehånd
- `research/`: råfunn med kilder
