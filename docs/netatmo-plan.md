# Plan: Netatmo i v2

Mål: bruke målt temperatur og luftfuktighet per sted, slik at pleieplanen kan følge virkeligheten i stedet for tall som er tastet inn for hånd.

## Hva v1-dataene viser (snitt, °C)

| Sted | Modul | Sommer | Vinter |
|---|---|---|---|
| Balkong (ute) | `02:…` utemodul | 18,9 | **4,7** |
| Kontor | `03:…` innemodul | 25,8 | 24,3 |
| Soverom | `03:…` innemodul | 23,6 | 21,4 |
| Stue | `70:…` hovedstasjon | 25,2 | 23,7 |

- Inne er det 21–26 °C hele året, og rommene ligger innenfor ca. 4 grader av hverandre. Temperatur alene vil derfor endre lite i en innendørs plan.
- Det som varierer, er **luftfuktigheten** (tørr i fyringssesongen) og **balkongen** (den eneste kalde plassen).
- v1 hentet bare snitt for 12 måneder én gang, med tokens limt inn for hånd. Tokenene lå i klartekst og ble sendt til nettleseren. Bruk ikke de gamle; lag nye.

## Hva målingene skal brukes til (størst nytte først)

1. **Dusjing etter målt luftfuktighet.** I dag bestemmes dusjing av sonens luftfuktighet (lav/normal/høy, satt for hånd) eller av kalenderen (oktober–april). Med Netatmo settes sonens luftfuktighet fra snittet de siste 14 dagene (under 35 % lav, over 55 % høy), og dusjing vises akkurat når luften er tørr.
2. **Tall til AI-planen.** `tempSummerAvg` og `tempWinterAvg` på stedet fylles automatisk fra målingene. AI-plan, «Hvor kan den stå?» og diagnose bruker dem allerede. Legg til siste 30 dagers laveste og høyeste temperatur.
3. **Balkongen.** Målt utetemperatur gir frostvarsel i tillegg til met.no (balkongen kan avvike), og viser hvor mange dager under 0 °C siste vinter, nyttig for overvintring på balkongen.
4. **Temperaturfaktor i intervallet (valgfritt, til slutt).** Bare for store avvik: mer enn 3 °C fra stedets eget 60-dagers snitt (hetebølge, eller varmen av mens du er borte). Vises i «Hvorfor disse intervallene?». Den konstante forskjellen mellom rom tas allerede av læringen («Var jorden tørr?»), så den telles ikke to ganger.

## Tilkobling

- **Netatmo Connect** (OAuth2, rettighet `read_station`). Du registrerer en egen app på dev.netatmo.com og får klient-ID og hemmelighet. Redirect-adresse: `https://<domenet>/api/netatmo/callback`.
- Env: `NETATMO_CLIENT_ID`, `NETATMO_CLIENT_SECRET`, `NETATMO_ENC_KEY` (nøkkel som krypterer tokenene i databasen).
- Tokenene lagres på serveren, krypterte, i en egen tabell (aldri sendt til nettleseren). Netatmo gir ny refresh-token for hver fornyelse, så den nye lagres umiddelbart.
- «Koble til Netatmo» i Innstillinger sender deg til Netatmo og tilbake. Så velger du hvilken modul som hører til hvert sted (modul-ID-ene fra v1 kan fylles inn på forhånd).

## Data

- Én tabell med **daglige verdier per sted**: dato, laveste, høyeste og snitt-temperatur, snitt-fuktighet, antall målinger. Daglig henting, og ved første tilkobling hentes 12 måneder bakover.
- Ingen minuttdata. Daglige tall holder til alt over, og tabellen blir liten.

## Rekkefølge

| Steg | Innhold | Skjemaendring |
|---|---|---|
| N1 | Tilkobling, velg modul per sted, daglig henting, 12 måneders historikk, enkel visning per sted (siste verdier og 30 dager) | to tabeller (tilkobling og daglige verdier) og en kolonne for modul-ID på sted |
| N2 | Temperatur og fuktighet settes automatisk på sted og sone, og følger med til AI-prompter | ingen |
| N3 | Dusjing etter målt fuktighet, frostvarsel fra balkongmodulen | ingen |
| N4 | Temperaturfaktor ved store avvik (valgfritt) | ingen |

## Det jeg trenger fra deg

1. En Netatmo-app på dev.netatmo.com (klient-ID og hemmelighet), når vi starter N1.
2. Svar på spørsmålene i meldingen.
