# Design: hendelser, logg og pleieplan (v2)

## Problemet i v1
- **Tre steder å logge:** oppgaver og logg ligger i samme liste (`tasks.json`), livssyklus i `plant.lifecycleHistory` og bilder i `plant.photoHistory`.
- **Oppgaver lages på forhånd:** neste oppgave opprettes som en ny rad når den forrige fullføres. Det ga duplikater, og angre ble komplisert.
- **Flytting gir ingen spor:** endres rom eller sone i «Rediger», lages oppgavene på nytt. Planen fra Gemini blir likevel stående, og ingen hendelse logges.

## Prinsipp for v2: én logg, og planen regnes ut

```
plant ──┬── schedule (én rad per oppgavetype: intervall, snoozed_until, aktiv)
        ├── event     (ALT som har skjedd, både stell og milepæler)
        └── photo     (kan knyttes til en hendelse)
```

- **Det finnes ingen oppgaverader.** «Neste vanning» = siste vanningshendelse + intervall (eller `snoozed_until` hvis den er satt). Angre betyr da bare å slette hendelsen.
- **Alt som skjer er en hendelse** i samme tabell, med to typer:

| Type | Eksempler | Hvor ofte | Registreres |
|---|---|---|---|
| **Stell** | vannet, gjødslet, sprøytet, beskåret, rotert | ofte | Ett trykk, uten skjema |
| **Milepæl** | sådd, kjøpt, plantet ut, ompottet, flyttet, tatt inn, dvale, våknet, høstet, diagnostisert, friskmeldt, delt, stikling tatt | sjelden | Kort skjema med dato (dag eller måned), notat og foto |

## Milepæler kan endre planten

En milepæl kan inneholde **flere handlinger** og **endre plantens oppsett**. Da lages det én hendelse i stedet for flere.

**Eksempel: Physalis tatt inn for vinteren**
```
Hendelse 2026-10-15  «Tatt inn for vinteren»
  handlinger: [gravd opp, beskåret kraftig, plantet i potte, flyttet inn]
  endringer:  sted   Pallekarm (ute, regnutsatt, i bakken) → Stue, sørvindu
              potte  —                                    → 5 L plast, med drenering
              jord   hagejord                             → allround
  notat:      «Klippet ned til ca. 20 cm»
  foto:       [før] [etter]
```

**Hva endringen gjør med planen:**
1. Hendelsen lagrer **før og etter**, så historikken viser «Ute i pallekarm → Inne i stue».
2. Plantens oppsett oppdateres, og planen **regnes ut på nytt**:
   - Ute → inne: værstyringen slås av (regn teller ikke lenger), og potte, jord og romtemperatur brukes.
   - Læringen («var jorden tørr?») nullstilles, fordi den gjaldt de gamle forholdene.
3. **Midlertidige justeringer** etter store inngrep, med sluttdato. De vises i appen med begrunnelse, for eksempel «Mindre vann i 3 uker etter ompotting og nedklipping»:

   | Milepæl | Midlertidig justering |
   |---|---|
   | Ompottet | Ingen gjødsling i 6 uker |
   | Kraftig beskåret eller nedklippet | Sjeldnere vanning til nye skudd kommer, ca. 3–4 uker |
   | Tatt inn fra ute | Påminnelse om å se etter skadedyr etter 1 og 2 uker |
   | Plantet ut eller herdet | Hyppigere vanning de første 2 ukene |

4. **Spør om Gemini skal lage ny plan.** Ved så store endringer (ute → inne, staude som overvintres) tilbyr appen «Lag ny plan for nye forhold?». Gemini får hendelsen og den gamle planen med i svaret. Den nye planen må godkjennes før den tas i bruk, så den aldri endres i stillhet.

**Å bytte rom i redigeringsskjemaet** blir også en milepæl («Flyttet»), så historikken følger med uansett hvor endringen gjøres.

## Det skal være raskt å logge
- **Stell:** ett trykk på avkrysningen. Langt trykk åpner valg for dato, notat og gjødsel (som i v1).
- **Milepæl:** «+ Hendelse» på plantesiden, velg en mal («Ompottet», «Tatt inn», «Plantet ut» …). Malen forhåndsvelger handlinger og spør bare om det som endres. Det skal ta 3–4 trykk.
- Egne hendelsestyper er tillatt, som i v1.

## Import fra v1, uten å miste noe

| v1 | v2 |
|---|---|
| `tasks.json`, fullførte oppgaver | `event` (stell), med notat, dato og gjødsel-ID |
| `tasks.json`, åpne oppgaver | Kastes. Neste forfall regnes ut fra planen. Aktiv snooze → `schedule.snoozed_until` |
| `plant.lifecycleHistory` | `event` (milepæl), med `date_precision` (dag eller måned) |
| `plant.photoHistory` og `photo` | `photo`-tabell med miniatyrer. Kobles til en hendelse samme dag hvis den finnes |
| `plant.geminiPlan` | `schedule`-rader og plantens plan-felter |
| Hele det originale v1-objektet | Lagres i en `legacy_json`-kolonne per plante, så ingen data går tapt selv om noe ikke passer |

Importen bruker **live-data fra serveren**, ikke de lokale dev-dataene.

## Venstre- og høyrehånd
- Innstilling **«Hånd: venstre / høyre»**, som gjelder hele appen.
- Den speiler oppgaveradene: avkrysning og utsett ligger på samme side som tommelen, og bilde og navn på motsatt side.
- Den flytter også «+»-knappen og bunnark-knappene til samme side.
- Sveip følger med: sveip *mot* tommelsiden = fullfør, og sveip *bort* fra den = utsett.
- Lagres per bruker i databasen, så valget følger med til nye enheter.
