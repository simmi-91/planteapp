import { Check, ChevronRight, Droplets, FlaskConical, Hand, LogOut, MapPin, Package, SunMoon, Thermometer } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { HandedRow } from '../components';
import { api } from '../lib/api';
import { useMe, useSettings, useUpdateSettings } from '../lib/hooks';
import { useTheme, type Theme } from '../lib/theme';
import { AwaySettings } from '../components/AwaySettings';
import { NotificationSettings } from './NotificationSettings';
import { WeatherSettings } from './WeatherSettings';

const links = [
  { to: '/innstillinger/steder', label: 'Steder og soner', sub: 'Rom, balkong, lys og luftfuktighet', icon: MapPin },
  { to: '/innstillinger/potter', label: 'Potter', sub: 'Potter og kasser som planter deler', icon: Package },
  { to: '/innstillinger/gjodsel', label: 'Gjødsel', sub: 'Gjødseltyper og standardgjødsel', icon: FlaskConical },
  { to: '/innstillinger/netatmo', label: 'Netatmo', sub: 'Mål temperatur og fuktighet per sted', icon: Thermometer },
];

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Som enheten' },
  { value: 'light', label: 'Lyst' },
  { value: 'dark', label: 'Mørkt' },
];

export function SettingsPage() {
  const me = useMe().data?.user;
  const settings = useSettings();
  const update = useUpdateSettings();
  const qc = useQueryClient();
  const handedness = settings.data?.handedness ?? 'right';
  const [theme, setTheme] = useTheme();

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    qc.setQueryData(['me'], { user: null });
  }

  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-bold">Innstillinger</h1>

      <div className="space-y-3 rounded-3xl bg-surface p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Hand size={18} aria-hidden /> Hånd når du vanner
        </h2>
        <p className="text-sm text-subtle">
          Hvilken hånd holder du mobilen i mens du vanner? Avkrysning og utsett på oppgavene på I dag legges nær tommelen, og sveip følger
          samme side. Andre knapper i appen står alltid på samme sted.
        </p>
        <div className="flex rounded-full bg-muted p-1" role="radiogroup" aria-label="Hånd når du vanner">
          {(['left', 'right'] as const).map((h) => (
            <button
              key={h}
              role="radio"
              aria-checked={handedness === h}
              onClick={() => update.mutate({ handedness: h })}
              className={`flex-1 rounded-full py-2 text-sm font-medium ${handedness === h ? 'bg-primary text-on-primary' : ''}`}
            >
              {h === 'left' ? 'Venstre' : 'Høyre'}
            </button>
          ))}
        </div>
        <div className="rounded-2xl bg-bg p-3" aria-label="Forhåndsvisning">
          <HandedRow
            actions={
              <span className="flex size-10 items-center justify-center rounded-full border-2 border-primary">
                <Check size={18} aria-hidden />
              </span>
            }
          >
            <p className="font-medium">Monstera</p>
            <p className="flex items-center gap-1 text-sm text-subtle">
              <Droplets size={14} aria-hidden /> Vann
            </p>
          </HandedRow>
        </div>
      </div>

      <div className="space-y-3 rounded-3xl bg-surface p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <SunMoon size={18} aria-hidden /> Utseende
        </h2>
        <p className="text-sm text-subtle">Lyst eller mørkt tema. «Som enheten» følger innstillingen på mobilen eller PC-en. Valget gjelder bare denne enheten.</p>
        <div className="flex rounded-full bg-muted p-1" role="radiogroup" aria-label="Utseende">
          {THEMES.map(({ value, label }) => (
            <button
              key={value}
              role="radio"
              aria-checked={theme === value}
              onClick={() => setTheme(value)}
              className={`flex-1 rounded-full py-2 text-sm font-medium ${theme === value ? 'bg-primary text-on-primary' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <nav aria-label="Steder og utstyr" className="divide-y divide-muted rounded-3xl bg-surface px-4">
        {links.map(({ to, label, sub, icon: Icon }) => (
          <Link key={to} to={to} className="flex min-h-14 items-center gap-3 py-3">
            <Icon size={20} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{label}</span>
              <span className="block truncate text-sm text-subtle">{sub}</span>
            </span>
            <ChevronRight size={18} aria-hidden className="shrink-0 text-subtle" />
          </Link>
        ))}
      </nav>

      <WeatherSettings />

      <NotificationSettings />

      <AwaySettings />

      {me && (
        <div className="flex items-center justify-between rounded-3xl bg-surface p-4">
          <div className="min-w-0">
            <p className="truncate font-medium">{me.name ?? me.email}</p>
            <p className="truncate text-sm text-subtle">{me.email}</p>
          </div>
          <button onClick={logout} className="flex items-center gap-1 rounded-full bg-muted px-4 py-2 text-sm">
            <LogOut size={16} aria-hidden /> Logg ut
          </button>
        </div>
      )}
    </section>
  );
}
