# Planteapp v1: funksjoner og vurdering

Enkel oversikt over hva som finnes i `/_server_/planteapp`, og om det bør bli med videre.
Detaljer med fil:linje står i `research/03-planteapp-v1-kartlegging.md`.

**✅ Ta med** · **🤔 Vurder** · **❌ Dropp**

## Tilleggsfunksjoner (ting Planta ikke har eller tar betalt for)

| Funksjon | Hva den gjør | Vurdering |
|---|---|---|
| Gjødselregister | Egne gjødseltyper med NPK, dose, «best for» og «unngå for». AI-en bruker dem. | ✅ Den sterkeste unike funksjonen |
| Vannkanne-modus | Velg gjødselen som er i kanna, så registrerer ett trykk både vanning og gjødsling | ✅ |
| Gjødsling teller som vanning | Avkryssing for «vannet også» | ✅ |
| Potter som egen ting | Flere planter i én potte (balkongkasser), gjødsling samlet per potte | ✅ |
| Ferie og vanningssystem | Sett en plante eller potte på ferie, så samles vanningene | ✅ |
| Samle oppgaver | «Samle gjødsling til fredag (5 oppgaver)» | ✅ Unik og trenger ikke AI |
| Diagnose med chat | Bilde gir diagnose, du kan stille oppfølgingsspørsmål, og modellen kjenner plantens logg | ✅ Bedre enn Dr. Planta |
| Plantejournal | Livssyklus (kjøpt, sådd, ompottet, høstet …), med dato på dags- eller månedspresisjon | ✅ |
| Dvale med vekk-opp | Plante i dvale får en påminnelse når den skal vekkes | ✅ |
| Utendørs og grønnsaker | Ettårig eller staude, regnutsatt, hypping, herding | ✅ |
| Lysdata per sone | Vindusretning, avstand og lux sommer/vinter (tastes inn) | ✅ + legg til lysmåler |
| Værvarsel | 7 dager fra met.no på hjemskjermen | ✅ Bruk det mer (frost- og regnvarsel) |
| «Hvor kan den stå?» | AI rangerer sonene dine for en plante | ✅ |
| Masseregistrering | Velg flere planter og registrer samme stell | ✅ Men lag det raskere |
| «Sist stelt»-ikoner | Små ikoner på plantekort | ✅ |
| Angre fullføring | Angre en avkrysning | ✅ Planta mangler dette |
| Arkiv | Arkiver og gjenopprett planter | ✅ |
| Gjenkjenning av frøposer | AI leser teksten på frøposen | ✅ |
| AI-pleieplan | Gemini lager hele planen per plante | 🤔 Bruk heller en regelbasert plan + AI-forslag |
| Dupliser plante | Kopier en plante | 🤔 Har feil: kopien deler bildefil med originalen |
| «Hva kan vokse her?» | AI foreslår planter per sone | 🤔 Morsom, men brukes sjelden |
| AI-dagsoversikt | AI oppsummerer dagens oppgaver | 🤔 Kan lages uten AI |
| Netatmo-temperatur | Temperatur per rom fra Netatmo | 🤔 Bare halvferdig (token limes inn manuelt) |
| AI-sesongtips | To setninger om årstiden | ❌ Lav nytte |
| Velge Gemini-modell i appen | Innstilling for modell-ID | ❌ Bør ligge i serveroppsettet |

## Kjernefunksjoner (på nivå med Planta), alle ✅
I dag og Kommende, gjentakende oppgaver, utsett, fullfør med notat og dato (kort og langt trykk), «Gjør nå», planteliste med søk, filter og visninger, plantedetalj, rom og soner, bildegalleri og pleielogg.

## Bør ikke tas med slik de er
- **Bildelagring uten nedskalering.** Dette er hovedårsaken til lagg.
- **JSON-filer som database.** Bytt til SQLite.
- **Oppgaver og logg i samme liste.** Det ga duplikat-feil.
- **Åpent API uten innlogging.** Gemini-nøkkelen kan misbrukes, og Netatmo-tokens sendes til nettleseren.
