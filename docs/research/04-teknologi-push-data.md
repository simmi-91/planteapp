# 04 – Teknologi, push-varsler og plantedata

*Research utført 2026-10-28. Kilder er lenket i hvert avsnitt. Påstander jeg ikke har kunnet bekrefte i en primærkilde er merket **(usikker)**.*

---

## TL;DR – hovedanbefalinger

1. **Push på Android fungerer godt som PWA** med standard Web Push (Service Worker + Push API + VAPID). Det krever HTTPS med gyldig sertifikat. Enkleste vei på hjemmeserver: **Tailscale Serve** (bare for deg, uten åpne porter) eller **Caddy + eget domene** / **Cloudflare Tunnel** (hvis andre også skal bruke appen).
2. **Push-meldingene går ikke direkte fra serveren til mobilen.** Serveren sender til Googles push-tjeneste (FCM), som leverer til Chrome. Mobilen trenger altså **ikke** å nå serveren for å få varselet, bare for å åpne appen.
3. **Påminnelser planlegges på serveren:** en enkel løkke i backend sjekker hvert minutt hvilke planter som skal vannes og sender push. Det trengs ingen egen jobbkø.
4. **Anbefalt stakk:** **Vite + React (SPA, PWA via `vite-plugin-pwa`) + Hono på Node + SQLite (Drizzle) + `web-push`**, én prosess bak Caddy/Tailscale. Du beholder React/zustand/shadcn-kunnskapen, men kvitter deg med SSR- og RSC-laget som gjorde v1 tungt. Alternativ: SvelteKit (raskest på mobil, men nytt rammeverk).
5. **Plantedata:** Pl@ntNet (500 gratis identifiseringer/dag) for gjenkjenning, Wikidata/GBIF/Artsdatabanken for navn og taksonomi, og en **egen kuratert pleietabell** for vann/lys/giftighet. Perenual er gratis, men begrenset (100 forespørsler/dag, ID 1–3000). **OpenFarm er nedlagt** (april 2025). **Trefle lever** (beta), men har lite pleiedata for husplanter.
6. **Lysmåler:** Ambient Light Sensor API er fortsatt eksperimentelt og ligger bak flagg. Bruk kamera (`getUserMedia`) og gi **grove kategorier** (lite/middels/mye lys), ikke presise lux-tall.
7. **Sykdomsdiagnose:** Kindwise plant.health (ca. €0,05 per kall, 548 klasser, mest husplanter) eller Claude med bilde (ca. €0,001–0,02 per diagnose avhengig av modell). For en privat app er LLM-varianten billigst og mest fleksibel.

---

## 1. Web Push på Android via PWA

### 1.1 Byggeklossene

| Del | Hva den gjør |
|---|---|
| **Service Worker** | Et JS-skript som kjører i bakgrunnen, også når appen er lukket. Mottar `push`-hendelsen og viser varselet. |
| **Push API** | `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` gir et `PushSubscription`-objekt (endpoint-URL + nøklene `p256dh` og `auth`), som lagres på serveren. |
| **Notification API** | `Notification.requestPermission()` (må utløses av et brukertrykk), deretter `registration.showNotification()` i service workeren. |
| **VAPID** | Et nøkkelpar du genererer én gang. Den offentlige nøkkelen brukes ved subscribe, og den private signerer hver push. Chrome krever VAPID i praksis. |
| **Push-tjeneste** | Nettleserleverandørens tjeneste (FCM for Chrome, Mozilla autopush for Firefox). Serveren POSTer krypterte meldinger til endpoint-URL-en. Meldingen kan få `TTL`, `urgency` og `topic`. |

Kilder: [web.dev – Push notifications overview](https://web.dev/articles/push-notifications-overview), [MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), [Next.js PWA-guide (har et komplett push-eksempel som også kan brukes utenfor Next)](https://nextjs.org/docs/app/guides/progressive-web-apps).

**Viktig konsekvens for hjemmeserver:** Serveren gjør bare *utgående* HTTPS-kall til FCM og Mozilla. Selv om serveren bare er tilgjengelig via Tailscale, kommer varselet fram til mobilen via Googles infrastruktur. Mobilen må kunne nå serveren for å abonnere og for å åpne appen eller laste data. Med offline-cache i service workeren kan appen også åpnes uten nett.

### 1.2 HTTPS på hjemmeserver

Service workere og Push krever *secure context* (HTTPS med gyldig sertifikat, eller `localhost`). Et selvsignert sertifikat fungerer ikke praktisk på Android.

| Løsning | Hvordan | Fordeler | Ulemper |
|---|---|---|---|
| **Tailscale Serve** (anbefalt hvis bare du og familien skal bruke appen) | `tailscale serve --bg 3000` gir `https://maskin.tailnett.ts.net` med Let's Encrypt-sertifikat (DNS-01 via Tailscale). | Ingen åpne porter, ingen domene å kjøpe, gratis. Fungerer fint i WSL/Linux. | Mobilen må ha Tailscale-appen påslått for å åpne PWA-en (push kommer uansett). Maskinnavnet havner i de offentlige Certificate Transparency-loggene. |
| **Tailscale Funnel** | Som Serve, men offentlig på internett. Bare portene 443, 8443 og 10000. | Gratis på alle planer, ingen domene nødvendig. | Beta, båndbreddebegrenset, appen blir offentlig. Krever egen innlogging i appen. |
| **Cloudflare Tunnel** (`cloudflared`) | Daemon med utgående tunnel. Cloudflare terminerer HTTPS. | Gratis, ingen åpne porter, fungerer bak CGNAT. | Krever eget domene med Cloudflare-DNS. Cloudflare ser trafikken. |
| **Caddy + Let's Encrypt** | Caddy henter og fornyer sertifikater automatisk. Med DNS-01-plugin trengs ingen åpne porter. | Standard og robust. | Krever domene og enten portvideresending (80/443) eller DNS-01. |

Kilder: [Tailscale Funnel](https://tailscale.com/kb/1223/funnel), [Tailscale HTTPS-sertifikater](https://tailscale.com/kb/1153/enabling-https), [Cloudflare Tunnel-guide (flaviocopes)](https://flaviocopes.com/cloudflare-tunnel/), [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https).

**WSL-merknad:** WSL2 har eget NAT-nett. Tailscale bør kjøre *inne i* WSL-distroen, eller på Windows-verten med port-proxy. Ved portvideresending fra ruteren må Windows også videresende til WSL (`netsh interface portproxy`, eller `networkingMode=mirrored` i `.wslconfig`). **(usikker – avhenger av oppsettet ditt)**

### 1.3 Installering av PWA på Android

- **Chrome:** Krever et manifest med `name`, ikoner (192 og 512 px), `start_url`, `display: standalone` og en service worker. Chrome bygger da en **WebAPK**, slik at appen ser ut som en ekte app i appskuffen og i varslingsinnstillingene.
- **Samsung Internet:** Støtter Web Push (siden v4.0) og installering via et ikon i adressefeltet. Det finnes rapporter om ujevn oppførsel på noen Android-versjoner, og om at et trykk på varselet åpner nettleseren i stedet for den installerte appen. [Samsung Web Dev Guide](https://developer.samsung.com/browser/android/web-developer-guide.html), [Samsung-forum](https://forum.developer.samsung.com/t/regarding-pwa/35587), [PWABuilder #4777](https://github.com/pwa-builder/PWABuilder/issues/4777)
- **Firefox Android:** Støtter Web Push og «Legg til på startskjerm». Varsler må tillates både i nettstedets innstillinger *og* i Androids appinnstillinger for Firefox. Leveringen er mindre forutsigbar enn i Chrome **(usikker – bygger på eldre brukerrapporter)**. [techenclave-tråd](https://techenclave.com/t/push-notifications-not-working-on-firefox-android/253813)
- **Anbefaling:** Utvikle og test mot **Chrome på Android**.

### 1.4 Begrensninger på Android

- **Batterisparing/Doze:** FCM-meldinger med normal prioritet kan bli forsinket når telefonen er i dyp hvile. Sett `urgency: 'high'` på vanningspåminnelser (bør gi høy FCM-prioritet **(usikker på den nøyaktige mappingen)**). Aggressive produsent-ROM-er (Xiaomi, Huawei og andre) kan blokkere nettleseren i bakgrunnen, og da må brukeren unnta Chrome fra batterioptimalisering.
- **Chrome tilbakekaller varseltillatelser** automatisk for nettsteder med lite engasjement og mange varsler, men **installerte PWA-er er unntatt**. Altså: installer appen. [BleepingComputer](https://bleepingcomputer.com/news/security/google-says-chrome-cuts-7-billion-unwanted-android-notifications-a-day-to-fight-abuse), [Tom's Guide](https://www.tomsguide.com/computing/browsers/google-finally-adds-a-way-to-tame-notifications-on-chrome-heres-how-it-works)
- **Abonnementer kan dø.** Push-tjenesten svarer `404` eller `410 Gone` når abonnementet er ugyldig, og da skal serveren slette det. Hvis brukeren tømmer nettstedsdata, forsvinner abonnementet.
- **Lokale tidsplanlagte varsler uten server (Notification Triggers / `showTrigger`)** ble aldri lansert. Origin trial er avsluttet, og status er «Launch: not started». **Ikke bygg på dette.** [Chrome-dokumentasjon](https://developer.chrome.com/docs/web-platform/notification-triggers)
- Varsler kan ha handlingsknapper (`actions`, for eksempel «Vannet ✓» og «Utsett 1 dag»), som håndteres i `notificationclick` i service workeren. Det er en god UX-gevinst. Chrome på Android støtter knapper, men hvor mange som vises varierer.

### 1.5 Sende push fra egen server

| Språk | Bibliotek |
|---|---|
| **Node/Bun** | [`web-push`](https://github.com/web-push-libs/web-push) (`generateVAPIDKeys`, `setVapidDetails`, `sendNotification(sub, payload, {TTL, urgency, topic})`). De facto standard med 3,6k stjerner, men lav utgivelsestakt. Fungerer fortsatt fordi protokollen er stabil. |
| **Go** | [`SherClockHolmes/webpush-go`](https://github.com/SherClockHolmes/webpush-go) |
| **Python** | [`pywebpush`](https://github.com/web-push-libs/pywebpush) |

### 1.6 Planlegging av påminnelser (serversiden)

For én husholdning trengs ingen jobbkø (Redis/BullMQ). Anbefalt mønster:

1. Tabellen `plants` har `next_water_at` (UTC) og `water_interval_days`, gjerne med sesongjustering.
2. En **intern tikker** i backend kjører hvert minutt (`setInterval`, eller [`croner`](https://github.com/Hexagon/croner) / `node-cron`) og henter planter der `next_water_at <= now()` og `notified_at IS NULL`.
3. Planter grupperes per bruker til **ett** varsel («3 planter trenger vann»), med `topic: 'water-daily'` slik at nyere varsler erstatter eldre.
4. Respekter et brukervalgt tidspunkt (for eksempel kl. 08–09) og **stille timer**.
5. Når serveren starter, tas det igjen som ble tapt mens den var nede (idempotent, styrt av `notified_at`).
6. Alternativ: systemd-timer eller cron som kaller et internt endepunkt. Det er enklere å feilsøke, men gir én ting til å drifte.

Med PocketBase finnes innebygget cron (`cronAdd` i JS-hooks, eller `app.Cron()` i Go).

### 1.7 Alternativer til egen Web Push

- **ntfy** (selvhostet, Apache-2.0/GPLv2): Du POSTer `curl -d "Vann monsteraen" ntfy.example/planter` og mottar i ntfy-appen (Play/F-Droid) eller ntfy-PWA-en. Den har **innebygd forsinket levering** (`X-Delay`/`At: tomorrow, 9am`, maks 3 dager som standard), prioritet og klikk-URL. Mot en selvhostet server bruker Android-appen ikke Firebase, men en vedvarende tilkobling («instant delivery», ca. 0–1 % batteri per 17 timer ifølge dokumentasjonen). Ulemper: brukeren må installere en ekstra app, varselet kommer «fra ntfy» og ikke fra planteappen, og web-push i ntfy pauser etter en uke uten bruk. **Godt som reserve eller for egen bruk, men ikke primærløsningen.** [ntfy docs](https://docs.ntfy.sh/), [publisering/forsinkelse](https://docs.ntfy.sh/publish/), [web-abonnement](https://docs.ntfy.sh/subscribe/web/), [FAQ om batteri](https://docs.ntfy.sh/faq/)
- **Gotify:** Selvhostet, WebSocket-basert, Android-app. Ingen Web Push og ingen iOS. Enklere enn ntfy, men mindre fleksibel. [SaaSHub-sammenligning](https://www.saashub.com/compare-ntfy-vs-gotify)
- **UnifiedPush:** En åpen standard der ntfy fungerer som distributør. Den er relevant for native Android-apper, ikke for PWA. [unifiedpush.org](https://unifiedpush.org/users/distributors/ntfy/)

### 1.8 iOS i korte trekk

Web Push virker fra **iOS/iPadOS 16.4**, men **bare når PWA-en er lagt til på Hjem-skjermen**. Det krever manifest med `display: standalone`, at tillatelsen bes om etter et brukertrykk, og at serveren tillater `*.push.apple.com`. Apple Developer-konto trengs ikke. Samme kode og samme `web-push`-bibliotek fungerer. [WebKit-blogg](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/). Safari har senere fått «Declarative Web Push», men det er ikke nødvendig her **(usikker på detaljene)**.

---

## 2. Teknologistakk for en rask, lettvekts selvhostet PWA

### 2.1 Hvorfor v1 trolig ble treg

Typiske årsaker med Next.js 16 + React 19: mye `"use client"` sammen med SSR og hydrering av store komponenttrær, `next dev` (som er mye tregere enn en produksjonsbuild), tunge shadcn/Radix-trær i lange lister uten virtualisering, zustand-selectors som re-rendrer hele lister, og bilder uten `sizes` eller komprimering. **En planteapp for én husholdning trenger verken SSR, SEO eller RSC.** Det er ren klientlogikk mot et lite API.

### 2.2 Sammenligning

| Alternativ | Ytelse på mobil | Drift på egen server | Offline/PWA | Push | Kommentar |
|---|---|---|---|---|---|
| **A. Next.js 16 gjort riktig** (statisk eksport eller minimal SSR, Serwist for SW) | God hvis disiplinert, men React-runtime på ~45 kB gzip pluss Next-runtime. | Node-prosess, mange bevegelige deler. | Serwist (etterfølgeren til next-pwa) fungerer, men legger til et ekstra lag. | Offisiell guide med Server Actions og `web-push`. | Du kjenner det, men det er overkill her og var kilden til problemene. [Next PWA-guide](https://nextjs.org/docs/app/guides/progressive-web-apps) |
| **B. SvelteKit** (adapter-node eller adapter-static) | **Best.** Svelte 5 gir typisk 1/3 av React-bundlen (anekdotisk: 3–5 kB mot 42–45 kB for en minimal app). | Én Node-prosess. | Innebygd `src/service-worker.js`. | Med `web-push` i en `+server.ts`-rute. | Nytt rammeverk å lære, og shadcn-svelte finnes. [Svelte 5 vs React 2026](https://alexcloudstar.com/blog/svelte-5-vs-react-2026/), [Edana](https://edana.ch/en/2026/06/14/svelte-vs-react-how-to-choose-the-right-javascript-framework-for-your-web-and-mobile-projects/) |
| **C. Vite + React SPA + Hono-API + SQLite** | Svært god. Ingen hydrering, statiske filer cachet av SW, bare API-kall over nett. | **Enklest:** én Node-prosess serverer `dist/` og `/api`. | `vite-plugin-pwa` med `strategies: 'injectManifest'` gir egen SW med push-handler. | `web-push` i Hono. | Gjenbruker React-, zustand- og shadcn-kunnskap. |
| **D. PocketBase (Go + SQLite) + valgfri frontend** | Backend svært rask, én binærfil på ~30–40 MB. | Superenkelt med én binærfil og innebygd admin-UI, auth, filopplasting (plantebilder!), realtime og cron. | Avhenger av frontend. | Ingen innebygd Web Push, så det må skrives i JS- eller Go-hook. | **Risiko:** fortsatt pre-1.0 (v0.41.1), og **GitHub-repoet ble arkivert 26.10.2026**. Videre utgivelser kommer fra `ganigeorgiev.com`. Dette er helt ferskt, så følg med. [GitHub releases](https://github.com/pocketbase/pocketbase/releases), [pocketbase.io](https://pocketbase.io/) |

### 2.3 Database

**SQLite er riktig valg:** én fil, null drift, mer enn rask nok for tusenvis av planter, og enkel backup (`sqlite3 .backup` eller Litestream). Bruk WAL-modus.

- **Drizzle ORM** + `better-sqlite3` (Node) eller `bun:sqlite`: typesikkert, lett, med migreringer.
- Postgres eller MySQL er unødvendig drift for dette formålet.
- Plantebilder lagres som filer på disk (eller i PocketBase), ikke som BLOB. Komprimer til WebP med maks ~1600 px på klienten før opplasting.

### 2.4 Anbefaling: **Alternativ C**

```
Android Chrome (installert PWA)
  └─ Vite + React 19 SPA, zustand, shadcn (kun nødvendige komponenter)
     ├─ vite-plugin-pwa (injectManifest): precache app-skall, runtime-cache bilder,
     │   push + notificationclick-handlere
     └─ IndexedDB (f.eks. Dexie) for offline-lesing og kø av «vannet»-handlinger
        ↕ fetch /api (JSON)
Caddy eller Tailscale Serve (HTTPS)
  └─ Node 22+/Bun: Hono
     ├─ statisk servering av dist/
     ├─ REST-API (planter, logg, bilder)
     ├─ web-push (VAPID) + minutt-tikker for påminnelser
     └─ SQLite (Drizzle, WAL)  + /data/images
```

**Begrunnelse:**
- **Ytelse:** Ingen SSR eller hydrering. App-skallet lastes fra SW-cache på millisekunder, og mobilen henter bare små JSON-svar.
- **Drift:** Én prosess, én SQLite-fil og én bildemappe. Det er lett å kjøre som en systemd-tjeneste eller i Docker i WSL/Linux.
- **Offline:** App-skallet og siste data ligger i IndexedDB. «Vannet»-trykk legges i kø og synkes når nettet er tilbake.
- **Push:** Standard `web-push` og et velprøvd mønster.
- **Lav læringskurve:** Du gjenbruker React, zustand og shadcn.

**Ytelsesråd uansett stakk:** virtualiser lange plantelister, bruk zustand-selectors med `shallow`, lazy-load ruter (`React.lazy`), komprimer bilder, og mål alltid på **produksjonsbuild** på en reell Android-telefon (Chrome DevTools remote debugging med CPU-throttling).

**Hvis du vil ha maksimal fart og er villig til å lære noe nytt:** SvelteKit med samme backend-mønster. **Hvis du vil skrive minst mulig backend:** PocketBase, men vær klar over arkiveringen og 0.x-statusen.

`vite-plugin-pwa`: Jeg fant ikke en eksplisitt bekreftelse på støtte for den nyeste Vite-versjonen. Sjekk `peerDependencies` ved oppsett **(usikker)**. [npm vite-plugin-pwa](https://npmjs.com/package/vite-plugin-pwa)

---

## 3. Kilder til plantedata og plantegjenkjenning

| Kilde | Hva den gir | Pris / gratiskvote | Lisens / vilkår | Status okt. 2026 |
|---|---|---|---|---|
| **Pl@ntNet API** | Artsgjenkjenning fra foto (50 000+ arter, 50+ språk), konfidens, lignende bilder. EU-hostet. | **Gratis: 500 identifiseringer/dag.** Pro: €1 000/år med betaling per bruk (fra €0,005 per identifisering). Ideell/forskning: gratis etter avtale. | Én gratis konto per person. Bilder lagres ikke. Kreditering («powered by Pl@ntNet») anbefales. Vilkårene sier ikke tydelig hvilken lisens svardata har **(usikker)**. | **Aktiv.** [Priser](https://my.plantnet.org/pricing), [vilkår](https://my.plantnet.org/terms_of_use) |
| **Plant.id / Kindwise** | Svært god gjenkjenning, pleieinfo i detaljendepunkter, og helsevurdering via plant.health. | 100 gratis kreditter ved registrering, deretter fra €0,05 per kreditt (minst €50 for 1 000), ned til €0,01 ved stort volum. Identifisering koster 1 kreditt, detaljsøk 0,5, og identifisering med helse (`health=all`) 2. Kreditter under 30 000 utløper ikke. | Kommersiell. | **Aktiv.** [Priser](https://kindwise.com/pricing), [FAQ](https://www.kindwise.com/faq) |
| **Perenual API** | Artsdata og pleieguider (vanning, sollys, giftighet, skadedyr og sykdommer), 10 000+ arter. | **Gratis «Personal»: 100 forespørsler/dag, men bare art-ID 1–3000 og sykdom-ID 1–100.** Premium $59,99/mnd. | Proprietær. Kommersiell bruk krever betalt plan. Det er uklart om data kan caches lokalt **(usikker – les vilkårene)**. | **Aktiv.** [Priser](https://perenual.com/subscription-api-pricing) |
| **Trefle** | Botanisk database (taksonomi, vekstdata), bygd for hage- og utendørsplanter. | Gratis med token. | Open source-prosjekt, data under ODbL **(usikker – fra tidligere dokumentasjon)**. | **Lever** (v2.9.10, «still in beta», 1 038 korrigeringer siste 30 dager), men har tidligere hatt lange nedetider. Svak på pleie av husplanter. [trefle.io](https://trefle.io) |
| **OpenFarm** | (Var: åpne dyrkingsguider for matplanter.) | – | Data CC0. | **Nedlagt 21.04.2025.** Repoet er arkivert. [FarmBot-blogg](https://farm.bot/blogs/news/sunsetting-openfarm) |
| **GBIF Species API** | Taksonomi, synonymer, trivialnavn (`/species/{key}/vernacularNames`), utbredelse og bilder. | Gratis, uten nøkkel. | Datasett har ulik lisens (CC0/CC BY/CC BY-NC). Bilder krever lisens per post. | **Aktiv.** [GBIF-forum om språk](https://discourse.gbif.org/t/language-and-the-species-api/2188) |
| **Artsdatabanken – Artsnavnebase** | **Norske navn** på arter (samarbeid med GBIF-Norge). | Gratis. | Merket «åpen lisens» på data.norge.no, men lisensfeltet er tomt **(usikker)**. | Aktiv. [data.norge.no](https://data.norge.no/en/datasets/d9987335-9fb1-33bd-a37a-0d498505fa8f/artsnavn) |
| **Wikidata** | Strukturerte fakta: vitenskapelig navn, norske etiketter, bilder (Commons) og lenker til GBIF/Pl@ntNet-ID. Noe giftighetsinfo finnes, men spredt. | Gratis (SPARQL/REST). | **CC0.** | Aktiv. [Wikidata Query Service](https://query.wikidata.org/) |
| **Wikipedia** | Beskrivende tekst og bilder (norsk/engelsk). | Gratis REST API. | Tekst under CC BY-SA (kreditering og deling på samme vilkår). | Aktiv. [REST API](https://en.wikipedia.org/api/rest_v1/) |
| **iNaturalist** | Observasjoner, taksonomi og bilder. | Det generelle API-et er gratis (maks ~60 forespørsler/min). **Computer vision-API-et er ikke offentlig.** Uoffisiell bruk blokkeres (403). | Bilder har ulik CC-lisens. | Aktiv, men **ikke bruk** iNaturalist til gjenkjenning. [utviklerside](https://inaturalist.ala.org.au/pages/developers), [forum](https://forum.inaturalist.org/t/hidden-computer-vision-api/41775) |
| **ASPCA giftliste** | Giftig/ikke giftig for katt, hund og hest, med symptomer. | Gratis å lese. | **Ingen åpen lisens og ikke noe API.** Bruk som referanse ved manuell kuratering, ikke til skraping. | Aktiv. [ASPCA](https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants) |
| **FloraDB husplante-sample (Hugging Face)** | 100 husplanter med lux min/maks, vanningsfrekvens, temperatur/fuktighet, giftighet for katt/hund og GBIF-ID. | Gratis prøvesett, fullt sett kommersielt. | Lisensen er ikke bekreftet **(usikker)**. | [HF-datasett](https://huggingface.co/datasets/Ichlibitiche/floradb-houseplants-care-sample) |

**Det finnes ingen god, åpen og komplett database for husplanters pleiebehov.** Det er nettopp det Planta tar betalt for.

**Anbefalt datastrategi:**
1. **Gjenkjenning:** Pl@ntNet (gratis, 500/dag er mer enn nok). Claude med bilde eller Kindwise kan brukes som reserve.
2. **Identitet og navn:** Gjenkjent vitenskapelig navn slås opp i GBIF og Wikidata (norsk navn, bilde, synonymer). Artsdatabanken brukes for norske navn.
3. **Pleiedata:** Bygg en **egen kuratert JSON- eller SQLite-tabell** for de ~100–200 vanligste husplantene. Felter: vannbehov (lav/middels/høy plus intervall sommer og vinter), lyskrav (lux-område eller kategori), fuktighet, temperatur, giftighet for katt og hund, gjødsling og jordtype. Fyll den halvautomatisk med en LLM, kontroller mot ASPCA og Wikipedia, og legg inn manuelle korrigeringer. Perenual (gratis-ID-ene 1–3000) kan brukes som kryssjekk.
4. **Ukjente arter:** Arv verdier fra slekt eller familie, eller la en LLM foreslå verdier som brukeren godkjenner.

---

## 4. Lysmåler i nettleseren

### 4.1 Ambient Light Sensor API

- Status: **eksperimentell, ikke Baseline**. Ifølge MDN krever API-et HTTPS, tillatelsen `ambient-light-sensor` og Permissions-Policy. [MDN AmbientLightSensor](https://developer.mozilla.org/en-US/docs/Web/API/AmbientLightSensor)
- I Chrome (også Android) ligger det fortsatt bak flagget `chrome://flags/#enable-generic-sensor-extra-classes` (siste bekreftede kilde er fra 2021 og et udatert demo-prosjekt). Jeg fant ingen tegn til at det er lansert som standard per 2026 **(usikker – Chrome Status-siden lot seg ikke lese)**. [W3C-liste 2021](https://lists.w3.org/Archives/Public/public-device-apis-log/2021Sep/0033.html), [Chrome Status](https://chromestatus.com/feature/5298357018820608)
- Ikke støttet i Firefox eller Safari.
- **Konklusjon:** Bruk det som en *valgfri bonus* med feature detection (`'AmbientLightSensor' in window`). Den egentlige løsningen må være kamerabasert.

### 4.2 Kamerabasert estimat (`getUserMedia`)

Fremgangsmåte:
1. `getUserMedia({ video: { facingMode: 'environment' } })` og tegn bildene til en canvas.
2. Beregn gjennomsnittlig luminans (Y = 0,2126R + 0,7152G + 0,0722B, etter lineærisering av sRGB).
3. **Problemet:** Kameraet har autoeksponering, så en mørk og en lys scene blir begge «middels grå». Les derfor `track.getCapabilities()` og `getSettings()` for `exposureTime`, `iso` og `exposureMode`. Hvis telefonen eksponerer dem (Chrome på Android gjør det på noen enheter), sett `exposureMode: 'manual'` med fast eksponering, eller kompenser: `EV ≈ log2(N² / t) − log2(ISO/100)`. Med kjent EV kan lux estimeres (`lux ≈ 2,5 · 2^EV` ved ISO 100, en grov tommelfingerregel). Støtten varierer fra enhet til enhet og må feature-testes. [MDN getCapabilities](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getCapabilities), [W3C Image Capture-status](https://github.com/w3c/mediacapture-image/blob/main/implementation-status.md)
4. Hvis eksponeringsdata mangler: la brukeren **kalibrere** én gang (for eksempel mot en lux-app med den ekte sensoren, eller «sett telefonen i vinduskarmen midt på dagen»), og bruk relative målinger.

**Nøyaktighet:** Selv native lux-apper med den ekte lyssensoren bommer på typisk **±30 % til over 100 %**. Ett laboratorietest fant opptil 113 % avvik, og det var stor variasjon mellom telefoner av samme modell. Uten kalibrering blir et kamerabasert estimat i nettleseren minst like upresist. **Godt nok for kategorier** (skygge < ~1 000 lux, halvskygge/indirekte ~1 000–5 000 lux, sterkt indirekte ~5 000–10 000 lux, direkte sol > 20 000 lux), som også er det plantene i praksis trenger. [DIAL lab-test](https://dial.de/en-GB/news/luxmeter-app-vs-measuring-device), [TMU-studie](https://www.torontomu.ca/content/dam/occupational-public-health/PosterPDFs/2018/2018-randa-messalam-smart-phone-illumination-apps.pdf), [DAAAM-oversikt](https://www.daaam.info/Downloads/Pdfs/science_books_pdfs/2022/Sc_Book_2022-003.pdf)

**UX-forslag:** Vis en målerskala med fire soner og plantens ønskede sone markert, i stedet for et lux-tall. Lagre målingen per plassering eller rom, ikke per plante.

---

## 5. Sykdomsdiagnose (tilsvarende «Dr. Planta»)

| Løsning | Hva | Pris | Vurdering |
|---|---|---|---|
| **Kindwise plant.health** | 548 klasser (sopp, bakterier, virus, skadedyr, abiotiske problemer og ufarlige look-alikes). Annoteringene gjelder **mest husplanter og prydplanter**. Gir behandlingsråd og lokaliserte navn. `health=auto` kjører full diagnose bare hvis planten ser syk ut. | 1 kreditt per diagnose (2 med identifisering), ca. **€0,05** ved minste pakke. 100 gratis kreditter. | Spesialisert og strukturert, god for husplanter. [plant.health](https://www.kindwise.com/plant-health), [priser](https://kindwise.com/pricing) |
| **Kindwise crop.health** | Samme konsept for landbruksvekster. | Samme kredittsystem. | Lite relevant for husplanter. |
| **Perenual sykdom** | Tekstdatabase over sykdommer (ID 1–100 gratis). | Gratis eller abonnement. | Ingen bildediagnose, kun oppslag. |
| **LLM med bilde (Claude)** | Send 1–3 bilder, artsnavn, plassering, vanningslogg og lysmåling. Be om strukturert JSON (`diagnose`, `sannsynlighet`, `tiltak`, `når_kontakte_ekspert`). Konteksten fra appens egen logg er en fordel som spesialiserte API-er ikke har. | Bildetokens ≈ (bredde × høyde) / 750, altså ~1 600 tokens for et bilde på ~1 100×1 100 **(sjekk dagens formel i dokumentasjonen)**. Med ~2 000 input- og ~800 output-tokens: **Claude Haiku 5.5** ($0,10/$0,50 per MTok) ≈ **$0,0006**, **Claude Sonnet 5.5** ($2/$10) ≈ **$0,012**, **Claude Opus 5.5** ($4/$20) ≈ **$0,024** per diagnose. | Svært billig for privat bruk og fleksibel, og kan svare på norsk. Kan hallusinere, så vis usikkerhet og «spør en ekspert»-råd. Bildene sendes til en tredjepart. [Claude-priser](https://claude.com/pricing), [Vision-dokumentasjon](https://docs.claude.com/en/docs/build-with-claude/vision) |

**Anbefaling:** Bruk LLM-diagnose (Sonnet-nivå for kvalitet, eventuelt Haiku først) med appens kontekst (art, lys, vanningshistorikk). Legg til Kindwise plant.health som «andre mening» hvis du vil ha en spesialisert modell. Begge kalles **fra serveren** slik at API-nøklene ikke havner i nettleseren.

Samme LLM-oppsett kan også brukes til å **fylle pleietabellen** (avsnitt 3) og til gjenkjenning når Pl@ntNet er usikker.

---

## 6. Konkurrenter – ideer verdt å låne

| App | Modell 2026 | Ideer å låne |
|---|---|---|
| **Planta** | Gratis basisapp. Premium (ca. $36/år, $9,99/mnd ifølge App Store) låser smarte påminnelser, identifisering, Dr. Planta, lysmåler, Care Share, guider og anbefalinger. [App Store](https://apple.co/3241Dmb), [Adapty paywall](https://adapty.io/paywall-library/planta-complete-plant-care/) | Pleieplan som tilpasses **rom, lys og årstid**. «Oppgaver i dag»-skjerm. **Care Share** (dele planter eller oppgaver med husstanden), som er enkelt å lage når du selvhoster med flere brukere. Utsett eller hopp over oppgave. |
| **Greg** | Gratis skanning. Presisjonsvanning, påminnelser for mer enn 5 planter og «Indoor Light Gauge» er bak abonnement ($29,99/år). [App Store](https://apps.apple.com/cd/app/id1512912236) | **Vannmengde beregnet fra pottestørrelse, potte-materiale og avstand til vindu.** Spør om potte (diameter, terrakotta eller plast, drenering) og vindusretning. Bruk **vindusretning og breddegrad** (Norge: sterk sesongvariasjon!) for å justere intervaller. Gi «sjekk jorda»-feedback («var jorda tørr?»), slik at intervallet tilpasses over tid. |
| **PictureThis** | Abonnement med begrenset antall gratis identifiseringer. Kjent for god gjenkjenning og **giftighetsvarsler for kjæledyr og barn**. [TechRadar](https://www.techradar.com/computing/websites-apps/picturethis) | Tydelig **giftighetsmerke** på plantekortet. «360-identifisering» (flere bilder gir bedre treff), som kan gjøres ved å sende flere bilder til Pl@ntNet, som også støtter flere organer per forespørsel. |
| **Blossom** | Abonnement med kort prøveperiode. Påminnelser, diagnose og lysmåler. [Digital Trends](https://uat4.www.digitaltrends.com/?p=3087147) | Enkel diagnoseflyt: ta bilde, få sannsynlige årsaker og en tiltaksliste. |
| **Gjennomgående** | Alt nyttig er låst bak abonnement. | Din fordel: **alt gratis og lokalt**, ingen reklame, data eid av deg, med eksport. Viktige lavthengende frukter: **vanningslogg med bilder (tidslinje per plante)**, **ferie-modus** (forskyv eller samle oppgaver), og **gruppering per rom** med én samlet daglig push. |

---

## 7. Åpne spørsmål og risiko

- **PocketBase-arkiveringen** (26.10.2026) er to dager gammel, og konsekvensene er uklare. Vurder igjen om noen uker hvis du vurderer PocketBase.
- **Ambient Light Sensor-status** bør bekreftes direkte i `chrome://flags` på din egen Android-telefon.
- **Perenual-vilkårene** om lokal lagring (caching) av data er ikke sjekket.
- **Push via Tailscale Serve:** Push-leveringen fungerer uavhengig av Tailscale (via FCM), men det bør testes at et trykk på varselet håndteres pent når Tailscale er av (vis cachet data og synk senere).
- Prisene for Claude og Kindwise kan endre seg. Sjekk de lenkede sidene før du budsjetterer.
