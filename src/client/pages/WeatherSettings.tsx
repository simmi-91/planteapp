import { CloudSun, LocateFixed, Search, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useSettings } from '../lib/hooks';
import { getPosition, type Place } from '../lib/weather';

/** Seksjonen «Sted for værvarsel» i innstillingene */
export function WeatherSettings() {
  const settings = useSettings();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const s = settings.data;
  const isSet = !!(s?.latitude && s.longitude);

  async function save(patch: { city: string | null; latitude: number | null; longitude: number | null }) {
    await api('/settings', { method: 'PATCH', body: JSON.stringify(patch) }).catch(() => setError('Kunne ikke lagre. Prøv igjen.'));
    await Promise.all([qc.invalidateQueries({ queryKey: ['settings'] }), qc.invalidateQueries({ queryKey: ['weather'] })]);
    setPlaces(null);
    setQ('');
  }

  async function useMyPosition() {
    setBusy(true);
    setError(null);
    try {
      const { lat, lon } = await getPosition();
      const { name } = await api<{ name: string | null }>(`/weather/reverse?lat=${lat}&lon=${lon}`).catch(() => ({ name: null }));
      save({ city: name ?? 'Min posisjon', latitude: lat, longitude: lon });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fikk ikke tak i posisjonen');
    } finally {
      setBusy(false);
    }
  }

  async function search(e: FormEvent) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ places: Place[] }>(`/weather/search?q=${encodeURIComponent(q.trim())}`);
      setPlaces(res.places);
    } catch {
      setError('Stedssøket svarer ikke. Prøv igjen, eller bruk posisjonen din.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-3xl bg-surface p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <CloudSun size={18} aria-hidden /> Sted for værvarsel
      </h2>
      <p className="text-sm text-subtle">Brukes til frostvarsel for uteplanter og forslag om å hoppe over vanning når det regner.</p>

      {isSet && (
        <div className="flex items-center gap-2 rounded-2xl bg-bg p-3">
          <p className="min-w-0 flex-1 truncate font-medium">{s?.city ?? 'Valgt sted'}</p>
          <button
            onClick={() => save({ city: null, latitude: null, longitude: null })}
            aria-label="Fjern sted"
            className="flex size-9 items-center justify-center rounded-full bg-muted"
          >
            <X size={16} aria-hidden />
          </button>
        </div>
      )}

      <button
        onClick={useMyPosition}
        disabled={busy}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary font-semibold text-on-primary disabled:opacity-50"
      >
        <LocateFixed size={18} aria-hidden /> Bruk min posisjon
      </button>

      <form onSubmit={search} className="flex gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Søk etter sted, f.eks. Tromsø"
          aria-label="Søk etter sted"
          className="min-w-0 flex-1 rounded-full bg-bg px-4 py-2.5 text-base"
        />
        <button
          type="submit"
          disabled={busy || q.trim().length < 2}
          aria-label="Søk"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted disabled:opacity-50"
        >
          <Search size={18} aria-hidden />
        </button>
      </form>

      {places && (
        <ul className="divide-y divide-muted rounded-2xl bg-bg px-3">
          {places.length === 0 && <li className="py-3 text-sm text-subtle">Fant ingen steder</li>}
          {places.map((p) => (
            <li key={`${p.lat},${p.lon}`}>
              <button
                onClick={() => save({ city: p.name, latitude: Math.round(p.lat * 100) / 100, longitude: Math.round(p.lon * 100) / 100 })}
                className="min-h-12 w-full py-2 text-left"
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      )}
      <p className="text-xs text-subtle">Værdata: MET Norway. Stedssøk: OpenStreetMap.</p>
    </div>
  );
}
