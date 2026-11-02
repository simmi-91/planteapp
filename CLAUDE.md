# Regler for denne kodebasen

- **Ikke gjør commit uten at brukeren eksplisitt ber om det.** Implementer, presenter hva som er gjort, og vent på "commit dette".
- Push til `main` deployer til serveren (GitHub Actions). Arbeid skjer direkte på `main`, uten egne grener eller pull requests.
- Før commit: kjør `pnpm typecheck`, `pnpm build` og `pnpm test`. Det finnes ingen test-server, og migreringer i `drizzle/` kjøres automatisk mot prod-databasen ved deploy.
- Ikke bruk data fra `/_server_/planteapp/data` (dev-data). Import skal bruke live-data fra serveren.
- Research og designbeslutninger ligger i `docs/` (start med `docs/OPPSUMMERING.md`).
