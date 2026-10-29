# Arbeidslogg

Hva som er gjort, av hvem og hvorfor. Nyeste øverst. Koordinatoren fører loggen når en leveranse er gjennomgått og ført inn på `v2`.
Oppgavene og status står i `docs/PLAN.md`.

## 2026-10-29

### Arbeidsplan og runde 1 startet (koordinator)
- Laget `docs/PLAN.md` med 15 gjenstående oppgaver i fire runder, avhengigheter og regler for arbeiderne.
- Runde 1: worker-1 tar #1 Planter, worker-2 tar #2 Innstillinger (steder, soner, potter, gjødsel), worker-3 tar #3 PWA og push.
- Arbeiderne jobber i hver sin git-worktree og committer ikke. Koordinatoren går gjennom, tester, fører inn på `v2`, logger her og committer per oppgave.

### Tidligere samme dag (før planen)
- **I dag-siden** (`1a34daf`, `3bdd77e`): oppgaver per rom og plante, fast romvelger, kort/langt trykk, hopp over forfalte, angre. Venstrehånd flytter bare knappene.
- **Dusjing** erstatter v1-«sprøyting» (vann på bladene). Vises bare inne, i fyringssesongen eller etter sonens luftfuktighet. Slått av for 10 arter som ikke trenger det.
- **Beskjæring** er ikke lenger en oppgave. Loggen beholdes.
- **Deploy og drift**: tabellprefiks `planteapp_` (prodbase deles med andre apper), `IMAGE_DIR`, pm2 starter appen direkte med node, v1-data importert i prod.
