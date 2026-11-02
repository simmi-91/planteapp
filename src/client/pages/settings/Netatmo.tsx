import { AlertTriangle, BatteryLow, Check, ChevronLeft, CircleCheck, Copy, Link2, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BottomSheet, Toast, type ToastData } from '../../components';
import { useHandedness } from '../../lib/hooks';
import { useLocations, type Location } from '../../lib/inventory';
import {
  minutesAgo,
  netatmoErrorText,
  suggestModule,
  useNetatmoDisconnect,
  useNetatmoModules,
  useNetatmoStatus,
  useNetatmoSync,
  useNetatmoToken,
  useSetLocationModule,
  type NetatmoModule,
  type NetatmoStatus,
} from '../../lib/netatmo';
import { Confirm, field, LoadState } from './common';

const ENV_VARS = [
  { key: 'clientId', name: 'NETATMO_CLIENT_ID' },
  { key: 'clientSecret', name: 'NETATMO_CLIENT_SECRET' },
  { key: 'encKey', name: 'NETATMO_ENC_KEY' },
] as const;

const KEY_COMMAND = 'openssl rand -base64 32';

const dateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;

/** Kodeboks med «Kopier»-knapp. Teksten brytes så den ikke gir sidescroll på 360 px. */
function CodeBox({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const left = useHandedness() === 'left';
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="space-y-2 rounded-2xl bg-bg p-3">
      <code className="block text-left text-sm break-all">{text}</code>
      <div className={`flex ${left ? 'justify-start' : 'justify-end'}`}>
        <button
          onClick={copy}
          aria-label={`Kopier ${label}`}
          className="flex min-h-10 items-center gap-1.5 rounded-full bg-muted px-4 text-sm font-medium"
        >
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
          {copied ? 'Kopiert' : 'Kopier'}
        </button>
      </div>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary" aria-hidden>
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-medium">
          <span className="sr-only">Steg {n}: </span>
          {title}
        </p>
        {children}
      </div>
    </li>
  );
}

function Notice({ tone, children }: { tone: 'ok' | 'error'; children: ReactNode }) {
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm ${tone === 'error' ? 'bg-alert-bg text-alert' : 'bg-muted'}`}>
      {tone === 'error' ? <AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0" /> : <CircleCheck size={18} aria-hidden className="mt-0.5 shrink-0" />}
      <span className="min-w-0 text-left">{children}</span>
    </p>
  );
}

function SetupSteps({ status }: { status: NetatmoStatus }) {
  return (
    <section className="space-y-4 rounded-3xl bg-surface p-4">
      <div>
        <h2 className="text-lg font-semibold">Sett opp Netatmo</h2>
        <p className="text-sm text-subtle">Dette gjør du bare én gang. Fire steg.</p>
      </div>
      <ol className="space-y-5">
        <Step n={1} title="Åpne appen din hos Netatmo">
          <p className="text-sm text-subtle">
            Gå til <b>dev.netatmo.com</b>, velg «My apps» og åpne appen for Planteapp. Har du ingen, lag en.
          </p>
        </Step>
        <Step n={2} title="Lim inn Redirect URI i appen">
          <p className="text-sm text-subtle">Kopier adressen under og sett den som «Redirect URI» i Netatmo-appen. Lagre.</p>
          <CodeBox text={status.redirectUri} label="Redirect URI" />
        </Step>
        <Step n={3} title="Legg tre linjer i .env på serveren">
          <p className="text-sm text-subtle">
            Kopier <b>Client ID</b> og <b>Client secret</b> fra Netatmo-appen og lim dem inn som <code>NETATMO_CLIENT_ID</code> og{' '}
            <code>NETATMO_CLIENT_SECRET</code>.
          </p>
          <p className="text-sm text-subtle">
            <code>NETATMO_ENC_KEY</code> lager du selv med kommandoen under. Den kommer ikke fra Netatmo; den brukes bare til å kryptere tokenene i databasen.
          </p>
          <CodeBox text={KEY_COMMAND} label="kommandoen" />
          <ul className="space-y-1.5" aria-label="Status for variablene">
            {ENV_VARS.map(({ key, name }) => {
              const ok = status.configured[key];
              return (
                <li key={key} className="flex items-center gap-2 text-sm">
                  {ok ? <Check size={18} aria-hidden className="shrink-0 text-primary" /> : <X size={18} aria-hidden className="shrink-0 text-alert" />}
                  <code className="min-w-0 text-xs break-all">{name}</code>
                  <span className={`ml-auto shrink-0 font-medium ${ok ? '' : 'text-alert'}`}>{ok ? 'på plass' : 'mangler'}</span>
                </li>
              );
            })}
          </ul>
        </Step>
        <Step n={4} title="Start appen på nytt">
          <p className="text-sm text-subtle">Last deretter denne siden på nytt. Da dukker «Koble til Netatmo» opp.</p>
        </Step>
      </ol>
    </section>
  );
}

function TokenAlternative({ onDone }: { onDone: () => void }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const save = useNetatmoToken();
  const left = useHandedness() === 'left';
  async function submit() {
    setError(null);
    try {
      await save.mutateAsync(token.trim());
      setToken('');
      onDone();
    } catch (err) {
      setError(netatmoErrorText(err));
    }
  }
  return (
    <details className="rounded-3xl bg-surface p-4">
      <summary className="min-h-9 cursor-pointer font-medium">Alternativ: lim inn token</summary>
      <div className="mt-3 space-y-3">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-subtle">
          <li>Gå til dev.netatmo.com og åpne appen din.</li>
          <li>Velg «Token generator».</li>
          <li>
            Velg scope <code>read_station</code> og trykk «Generate Token».
          </li>
          <li>
            Kopier <b>Refresh Token</b> (ikke Access Token) og lim den inn under.
          </li>
        </ol>
        <label className="block text-sm font-medium">
          Refresh Token
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className={`${field} font-mono`}
          />
        </label>
        {error && <Notice tone="error">{error}</Notice>}
        <div className={`flex ${left ? 'justify-start' : 'justify-end'}`}>
          <button
            onClick={submit}
            disabled={!token.trim() || save.isPending}
            className="min-h-11 rounded-full bg-primary px-5 font-semibold text-on-primary disabled:opacity-50"
          >
            {save.isPending ? 'Kobler til …' : 'Koble til med token'}
          </button>
        </div>
      </div>
    </details>
  );
}

function ConnectCard({ lastError }: { lastError?: string | null }) {
  return (
    <section className="space-y-3 rounded-3xl bg-surface p-4">
      <h2 className="text-lg font-semibold">Koble til Netatmo</h2>
      <p className="text-sm text-subtle">Du logger inn hos Netatmo og godkjenner at appen kan lese værstasjonen din. Du kommer tilbake hit etterpå.</p>
      {lastError && <Notice tone="error">{lastError}</Notice>}
      <a href="/api/netatmo/connect" className="flex min-h-14 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-on-primary">
        <Link2 size={22} aria-hidden /> Koble til Netatmo
      </a>
    </section>
  );
}

function ModuleCard({ m }: { m: NetatmoModule }) {
  const ago = minutesAgo(m.measuredAt);
  return (
    <li className="space-y-1 py-3 text-left">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{m.name}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{m.kind === 'ute' ? 'Ute' : 'Inne'}</span>
        {!m.reachable && <span className="rounded-full bg-alert-bg px-2 py-0.5 text-xs font-medium text-alert">Utilgjengelig</span>}
      </div>
      <p className="text-sm text-subtle">{m.stationName}</p>
      <p className="text-sm">
        {m.temperature != null ? `${m.temperature.toLocaleString('nb-NO')} °C` : '– °C'}
        {' · '}
        {m.humidity != null ? `${m.humidity} %` : '– %'}
        {ago && <span className="text-subtle"> · målt {ago}</span>}
      </p>
      {m.battery != null && (
        <p className={`flex items-center gap-1 text-sm ${m.battery < 20 ? 'text-alert' : 'text-subtle'}`}>
          <BatteryLow size={14} aria-hidden /> Batteri {m.battery} %{m.battery < 20 && ' – lavt'}
        </p>
      )}
    </li>
  );
}

function LocationPicker({ location, modules, onSaved }: { location: Location; modules: NetatmoModule[]; onSaved: (msg: string) => void }) {
  const set = useSetLocationModule();
  const [error, setError] = useState<string | null>(null);
  const current = location.netatmoModuleId ?? '';
  const currentModule = modules.find((m) => m.moduleId === current);
  const suggestion = !current ? suggestModule(location.name, modules) : undefined;
  const mismatch = currentModule && location.isOutdoor && currentModule.kind === 'inne';

  async function choose(m: NetatmoModule | null) {
    setError(null);
    try {
      await set.mutateAsync({ id: location.id, module: m && { moduleId: m.moduleId, deviceId: m.deviceId } });
      onSaved(m ? `${location.name}: ${m.name}` : `${location.name}: ingen modul`);
    } catch {
      setError('Klarte ikke å lagre. Prøv igjen.');
    }
  }

  return (
    <li className="space-y-2 py-3 text-left">
      <label className="block text-sm font-medium">
        {location.name}
        {location.isOutdoor && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">Ute</span>}
        <select
          value={current}
          disabled={set.isPending}
          onChange={(e) => choose(modules.find((m) => m.moduleId === e.target.value) ?? null)}
          className={field}
        >
          <option value="">Ingen</option>
          {current && !currentModule && <option value={current}>Ukjent modul ({current})</option>}
          {modules.map((m) => (
            <option key={m.moduleId} value={m.moduleId}>
              {m.name} ({m.kind === 'ute' ? 'ute' : 'inne'}, {m.stationName})
            </option>
          ))}
        </select>
      </label>
      {suggestion && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-bg px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            Forslag: <b>{suggestion.name}</b>
          </span>
          <button onClick={() => choose(suggestion)} disabled={set.isPending} className="min-h-9 rounded-full bg-primary px-4 font-medium text-on-primary">
            Bruk
          </button>
        </div>
      )}
      {location.isOutdoor && !current && <p className="text-xs text-subtle">Et ute-sted bør ha en utemodul, ellers blir temperaturen feil.</p>}
      {mismatch && (
        <p className="flex items-start gap-1.5 text-xs text-alert">
          <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" /> Dette er et ute-sted, men modulen står inne. Velg en utemodul.
        </p>
      )}
      {error && <p role="alert" className="text-xs text-alert">{error}</p>}
    </li>
  );
}

function Connected({ status, say }: { status: NetatmoStatus; say: (m: string) => void }) {
  const left = useHandedness() === 'left';
  const modulesQ = useNetatmoModules(true);
  const locationsQ = useLocations();
  const sync = useNetatmoSync();
  const disconnect = useNetatmoDisconnect();
  const [confirmOff, setConfirmOff] = useState(false);

  async function syncNow() {
    try {
      const r = await sync.mutateAsync();
      say(r.locations === 0 ? 'Ingen steder har modul ennå. Velg modul under først.' : `Hentet ${r.days} dager for ${r.locations} ${r.locations === 1 ? 'sted' : 'steder'}.`);
    } catch (err) {
      say(netatmoErrorText(err));
    }
  }
  async function off() {
    try {
      await disconnect.mutateAsync();
      setConfirmOff(false);
      say('Koblet fra Netatmo.');
    } catch {
      say('Klarte ikke å koble fra. Prøv igjen.');
    }
  }

  const modules = modulesQ.data ?? [];
  return (
    <>
      <section className="space-y-3 rounded-3xl bg-surface p-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <CircleCheck size={20} aria-hidden className="text-primary" /> Tilkoblet
        </h2>
        <dl className="space-y-1 text-left text-sm">
          {status.connectedAt && (
            <div className="flex justify-between gap-3">
              <dt className="text-subtle">Tilkoblet siden</dt>
              <dd>{dateTime(status.connectedAt)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt className="text-subtle">Sist hentet</dt>
            <dd>{dateTime(status.lastSyncAt) ?? 'Ikke hentet ennå'}</dd>
          </div>
        </dl>
        {status.lastError && (
          <>
            <Notice tone="error">{status.lastError}</Notice>
            <a href="/api/netatmo/connect" className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary font-semibold text-on-primary">
              <Link2 size={20} aria-hidden /> Koble til på nytt
            </a>
          </>
        )}
        <div className={`flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
          <button onClick={() => setConfirmOff(true)} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
            Koble fra
          </button>
          <button
            onClick={syncNow}
            disabled={sync.isPending}
            className="flex min-h-12 flex-[2] items-center justify-center gap-2 rounded-full bg-primary font-semibold text-on-primary disabled:opacity-60"
          >
            <RefreshCw size={18} aria-hidden className={sync.isPending ? 'animate-spin' : ''} /> {sync.isPending ? 'Henter …' : 'Hent data nå'}
          </button>
        </div>
      </section>

      <section className="space-y-2 rounded-3xl bg-surface p-4">
        <h2 className="text-lg font-semibold">Modulene dine</h2>
        {modulesQ.isPending ? (
          <LoadState query={modulesQ} />
        ) : modulesQ.isError ? (
          <Notice tone="error">{netatmoErrorText(modulesQ.error)}</Notice>
        ) : modules.length === 0 ? (
          <p className="text-sm text-subtle">Fant ingen moduler på kontoen din.</p>
        ) : (
          <ul className="divide-y divide-muted">
            {modules.map((m) => (
              <ModuleCard key={m.moduleId} m={m} />
            ))}
          </ul>
        )}
      </section>

      {modules.length > 0 && (
        <section className="space-y-2 rounded-3xl bg-surface p-4">
          <h2 className="text-lg font-semibold">Hvilken modul måler hvert sted?</h2>
          <p className="text-sm text-subtle">Velg modulen som står på stedet. Et ute-sted bør ha en utemodul.</p>
          {locationsQ.isPending || locationsQ.isError ? (
            <LoadState query={locationsQ} />
          ) : locationsQ.data.length === 0 ? (
            <p className="text-sm text-subtle">Du har ingen steder ennå.</p>
          ) : (
            <ul className="divide-y divide-muted">
              {locationsQ.data.map((l) => (
                <LocationPicker key={l.id} location={l} modules={modules} onSaved={say} />
              ))}
            </ul>
          )}
        </section>
      )}

      {confirmOff && (
        <BottomSheet title="Koble fra Netatmo" onClose={() => setConfirmOff(false)}>
          <h2 className="mb-3 text-lg font-semibold">Koble fra Netatmo?</h2>
          <Confirm
            message={<p>Tilgangen slettes fra serveren. Dataene som allerede er målt, beholdes. Du kan koble til igjen senere.</p>}
            confirmLabel="Koble fra"
            danger
            busy={disconnect.isPending}
            onCancel={() => setConfirmOff(false)}
            onConfirm={off}
          />
        </BottomSheet>
      )}
    </>
  );
}

export function NetatmoPage() {
  const status = useNetatmoStatus();
  const [params, setParams] = useSearchParams();
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const say = useCallback((message: string) => setToast({ id: Date.now(), message }), []);

  // Svar fra OAuth-callbacken: vis det, og rydd opp i adressen
  useEffect(() => {
    const result = params.get('tilkobling');
    if (!result) return;
    if (result === 'ok') setBanner({ ok: true, text: 'Koblet til Netatmo.' });
    else setBanner({ ok: false, text: params.get('melding') || 'Tilkoblingen til Netatmo mislyktes. Prøv igjen.' });
    setParams({}, { replace: true });
  }, [params, setParams]);

  const s = status.data;
  const needsSetup = s && Object.values(s.configured).some((v) => !v);

  return (
    <section className="space-y-4">
      <div className="space-y-2">
        <Link to="/innstillinger" className="-ml-1 inline-flex min-h-9 items-center gap-1 text-sm text-subtle">
          <ChevronLeft size={18} aria-hidden /> Innstillinger
        </Link>
        <h1 className="text-3xl font-bold">Netatmo</h1>
        <p className="text-sm text-subtle">Måler temperatur og luftfuktighet på hvert sted, så pleieplanen følger virkeligheten.</p>
      </div>

      {banner && <Notice tone={banner.ok ? 'ok' : 'error'}>{banner.text}</Notice>}

      {!s ? (
        <LoadState query={status} />
      ) : needsSetup ? (
        <SetupSteps status={s} />
      ) : s.connected ? (
        <Connected status={s} say={say} />
      ) : (
        <>
          <ConnectCard lastError={s.lastError} />
          <TokenAlternative onDone={() => say('Koblet til Netatmo.')} />
        </>
      )}

      <Toast toast={toast} onClose={closeToast} />
    </section>
  );
}
