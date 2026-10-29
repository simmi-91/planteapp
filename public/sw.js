// Service worker: gjør appen installerbar og viser push-varsler med handlingsknapper.
// Ingen caching: index.html er no-cache og assets har hash, så nettleseren tar seg av resten.
// Knappene kaller /api/push/action. Fetch fra service workeren til eget domene sender sesjonscookien.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const ICON = '/icon-192.png';
const BADGE = '/badge-96.png';

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Planteapp', {
      body: data.body || '',
      tag: data.tag || 'planteapp',
      renotify: true,
      icon: ICON,
      badge: BADGE,
      lang: 'nb',
      actions: data.actions || [],
      data: { url: data.url || '/' },
    }),
  );
});

async function openApp(url) {
  const target = new URL(url || '/', self.location.origin).href;
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const existing = windows[0];
  if (existing) {
    await existing.focus();
    return existing.navigate(target).catch(() => existing);
  }
  return self.clients.openWindow(target);
}

/** Fullfør dagens vanning ('vannet') eller utsett dagens oppgaver ('utsett'). Returnerer antall. */
async function runAction(action) {
  const res = await fetch('/api/push/action', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { count } = await res.json();
  // Åpne vinduer henter oppgavene på nytt
  for (const w of await self.clients.matchAll({ type: 'window' })) w.postMessage({ type: 'tasks-changed' });
  return count;
}
// Brukes av testene (Playwright kan ikke trykke på varselknapper)
self.runAction = runAction;

self.addEventListener('notificationclick', (event) => {
  const { action, notification } = event;
  notification.close();
  if (action !== 'vannet' && action !== 'utsett') {
    event.waitUntil(openApp(notification.data?.url));
    return;
  }
  event.waitUntil(
    runAction(action).catch(() =>
      // Utlogget eller uten nett: si fra, og la trykk på varselet åpne appen
      self.registration.showNotification('Kunne ikke registrere', {
        body: 'Trykk for å åpne appen og gjøre det der.',
        tag: 'feil',
        icon: ICON,
        badge: BADGE,
        data: { url: '/' },
      }),
    ),
  );
});
