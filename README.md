# Planteapp v2

Egen plantepleie-app (inspirert av Planta). Vite + React (PWA) · Hono · MySQL (Drizzle) · Google-innlogging.
Research og designvalg ligger i `docs/`. Start med `docs/OPPSUMMERING.md`.

## Kom i gang lokalt

```bash
pnpm install
cp .env.example .env      # og fyll inn det som trengs
pnpm db:up                # MySQL 8.4 i Docker på port 3307
pnpm dev                  # API på :8787, web på http://localhost:5173
```

Uten Google-oppsett: sett `DEV_LOGIN_EMAIL=dev@localhost` i `.env` og bruk «Dev-innlogging» på innloggingssiden. Dette fungerer bare lokalt.

Migreringer kjøres automatisk når serveren starter. Etter endringer i `src/server/db/schema.ts`: `pnpm db:generate`.

## Struktur

```
src/server/   Hono-API: auth/, db/ (schema + klient), routes/
src/client/   React SPA: pages/, lib/ (api + hooks), components.tsx
drizzle/      SQL-migreringer (genereres, commites)
docs/         research og design
```

## Deploy

Push til `main` bygger og deployer via GitHub Actions (`.github/workflows/deploy.yml`) til `/var/www/planteapp/app` på serveren, med pm2 på port 8031, helsesjekk på `/api/health` og automatisk rollback.

### Før første deploy av v2 (erstatter v1 på serveren)

1. **Ta vare på v1-dataene:** last ned `/var/www/planteapp/data/` (plants.json, tasks.json, settings.json, images/) til `v1-live-data/` lokalt. Mappen er i `.gitignore`. Deployen rører ikke `data/`, men v1 slutter å kjøre.
2. **MySQL på serveren:** Alle tabeller har prefikset `planteapp_`, og migreringstabellen heter `__drizzle_migrations_planteapp`, så databasen kan deles med andre apper. Brukeren trenger `CREATE`, `ALTER`, `INDEX`, `REFERENCES` og vanlig lese- og skrivetilgang. Med egen database:
   ```sql
   CREATE DATABASE planteapp CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
   CREATE USER 'planteapp'@'localhost' IDENTIFIED BY '<passord>';
   GRANT ALL ON planteapp.* TO 'planteapp'@'localhost';
   ```
3. **Google OAuth-klient** (console.cloud.google.com → Credentials → OAuth client ID → Web):
   redirect-URI `https://<domenet>/api/auth/google/callback`.
4. **Utvid `/var/www/planteapp/.env`** (behold `GEMINI_API_KEY`):
   ```
   NODE_ENV=production
   PORT=8031
   APP_URL=https://<domenet>
   DB_HOST=localhost
   DB_USER=planteapp
   DB_PASSWORD=<passord>
   DB_NAME=planteapp
   IMAGE_DIR=/var/www/planteapp/img
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ALLOWED_EMAILS=<din e-post>
   ```
5. `IMAGE_DIR` må være en absolutt sti utenfor `app/`. Deployen bytter ut hele `app/`, og stopper hvis bildemappen ligger der.
6. Domenet må ha HTTPS, ellers virker verken sikre cookies eller push-varsler.

### Import av v1-data

Leser `plants.json`, `tasks.json`, `settings.json` og `images/` fra v1 og legger alt inn på én bruker. Brukeren må ha logget inn én gang først. Skriptet kan kjøres flere ganger uten duplikater. Med `--dry-run` vises bare hva som ville blitt importert.

```bash
# Lokalt (fra v1-live-data/)
pnpm import:v1 --dry-run
pnpm import:v1

# På serveren, etter deploy
cd /var/www/planteapp/app
node --env-file=.env dist/server/import-v1.js /var/www/planteapp/data --dry-run
node --env-file=.env dist/server/import-v1.js /var/www/planteapp/data
```

Brukeren velges automatisk når `ALLOWED_EMAILS` har én e-post, ellers med `--email=<e-post>`.
