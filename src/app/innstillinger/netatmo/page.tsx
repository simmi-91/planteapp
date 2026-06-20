'use client';

import { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { fetchStationsData, fetchModuleTemperatures, ModuleTemperatureCache, NetatmoStation } from '@/lib/netatmo/client';
import { RefreshCw, Check, Thermometer, Copy } from 'lucide-react';

export default function NetatmoPage() {
  const { settings, updateSettings, locations, updateLocation } = useSettingsStore();

  const [deviceId, setDeviceId] = useState(settings.netatmoDeviceId ?? '');
  const [accessToken, setAccessToken] = useState(settings.netatmoAccessToken ?? '');
  const [refreshToken, setRefreshToken] = useState(settings.netatmoRefreshToken ?? '');
  const [savingCredentials, setSavingCredentials] = useState(false);
  const [credentialsSaved, setCredentialsSaved] = useState(false);

  const [stations, setStations] = useState<NetatmoStation[]>([]);
  const [fetchingModules, setFetchingModules] = useState(false);
  const [modulesError, setModulesError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [moduleIds, setModuleIds] = useState<Record<string, string>>(
    Object.fromEntries(locations.map((l) => [l.id, l.netatmoModuleId ?? '']))
  );
  const [savingLocation, setSavingLocation] = useState<string | null>(null);
  const [savedLocation, setSavedLocation] = useState<string | null>(null);

  const [caches, setCaches] = useState<Record<string, ModuleTemperatureCache | null>>({});
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    const loaded: Record<string, ModuleTemperatureCache | null> = {};
    for (const loc of locations) {
      if (loc.netatmoModuleId) {
        try {
          const raw = localStorage.getItem(`netatmo-cache-${loc.netatmoModuleId}`);
          loaded[loc.netatmoModuleId] = raw ? (JSON.parse(raw) as ModuleTemperatureCache) : null;
        } catch {
          loaded[loc.netatmoModuleId] = null;
        }
      }
    }
    setCaches(loaded);
  }, [locations]);

  useEffect(() => {
    setModuleIds(
      Object.fromEntries(locations.map((l) => [l.id, l.netatmoModuleId ?? '']))
    );
  }, [locations]);

  async function saveCredentials() {
    setSavingCredentials(true);
    setCredentialsSaved(false);
    try {
      await updateSettings({
        netatmoDeviceId: deviceId.trim(),
        netatmoAccessToken: accessToken.trim(),
        netatmoRefreshToken: refreshToken.trim() || undefined,
      });
      setCredentialsSaved(true);
      setTimeout(() => setCredentialsSaved(false), 2000);
    } finally {
      setSavingCredentials(false);
    }
  }

  async function handleFetchModules() {
    const token = settings.netatmoAccessToken?.trim();
    if (!token) {
      setModulesError('Lagre Access Token først.');
      return;
    }
    setFetchingModules(true);
    setModulesError(null);
    try {
      const result = await fetchStationsData(token);
      setStations(result);
      if (result.length === 0) setModulesError('Ingen stasjoner funnet.');
    } catch (err) {
      setModulesError(err instanceof Error ? err.message : String(err));
    } finally {
      setFetchingModules(false);
    }
  }

  function copyToClipboard(id: string) {
    navigator.clipboard.writeText(id).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    });
  }

  async function saveModuleId(locationId: string) {
    setSavingLocation(locationId);
    setSavedLocation(null);
    try {
      await updateLocation(locationId, { netatmoModuleId: moduleIds[locationId]?.trim() || undefined });
      setSavedLocation(locationId);
      setTimeout(() => setSavedLocation(null), 2000);
    } finally {
      setSavingLocation(null);
    }
  }

  const refreshAll = useCallback(async () => {
    const token = settings.netatmoAccessToken?.trim();
    const device = settings.netatmoDeviceId?.trim();
    if (!token || !device) {
      setFetchError('Fyll inn og lagre tilkoblingsinfo først.');
      return;
    }
    const locationsWithModule = locations.filter((l) => l.netatmoModuleId?.trim());
    if (locationsWithModule.length === 0) {
      setFetchError('Ingen lokasjoner har Module ID konfigurert.');
      return;
    }
    setFetching(true);
    setFetchError(null);
    const newCaches: Record<string, ModuleTemperatureCache | null> = { ...caches };
    try {
      await Promise.all(
        locationsWithModule.map(async (loc) => {
          const moduleId = loc.netatmoModuleId!;
          try {
            const result = await fetchModuleTemperatures(token, device, moduleId);
            localStorage.setItem(`netatmo-cache-${moduleId}`, JSON.stringify(result));
            newCaches[moduleId] = result;
            await updateLocation(loc.id, {
              tempSummerAvg: result.summerAvg,
              tempWinterAvg: result.winterAvg,
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            setFetchError(`Feil for "${loc.name}": ${msg}`);
          }
        })
      );
      setCaches({ ...newCaches });
    } finally {
      setFetching(false);
    }
  }, [settings.netatmoAccessToken, settings.netatmoDeviceId, locations, caches]);

  const MODULE_TYPE_LABELS: Record<string, string> = {
    NAModule1: 'Ute',
    NAModule2: 'Vindmåler',
    NAModule3: 'Regn',
    NAModule4: 'Inne (ekstra)',
    NAMain: 'Basestasjon',
  };

  return (
    <>
      <PageHeader title="Netatmo" backHref="/innstillinger" />

      <div className="p-4 space-y-6 max-w-lg mx-auto pb-12">

        {/* Seksjon 1: Tilkobling */}
        <div className="bg-white rounded-xl border border-[#D4E0CC] shadow-sm p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Thermometer size={18} className="text-[#7BAE4F]" />
            <h2 className="text-sm font-semibold text-[#2D5016]">Tilkobling</h2>
          </div>

          <p className="text-xs text-[#8FA882]">
            Opprett app og hent tokens på{' '}
            <a href="https://dev.netatmo.com" target="_blank" rel="noreferrer" className="underline text-[#7BAE4F]">
              dev.netatmo.com
            </a>
            . Device ID finner du i Netatmo-appen under «Administrer mitt hjem».
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="netatmo-device-id">Device ID</Label>
            <Input
              id="netatmo-device-id"
              placeholder="70:ee:50:xx:xx:xx"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              className="font-mono text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="netatmo-access-token">Access Token</Label>
            <Input
              id="netatmo-access-token"
              type="password"
              placeholder="Access token fra dev.netatmo.com"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              className="font-mono text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="netatmo-refresh-token">Refresh Token</Label>
            <Input
              id="netatmo-refresh-token"
              type="password"
              placeholder="Refresh token fra dev.netatmo.com"
              value={refreshToken}
              onChange={(e) => setRefreshToken(e.target.value)}
              className="font-mono text-sm"
            />
          </div>

          <Button
            onClick={saveCredentials}
            disabled={savingCredentials}
            className="w-full bg-[#2D5016] hover:bg-[#2D5016]/90 text-white"
          >
            {credentialsSaved ? (
              <><Check size={14} className="mr-1.5" /> Lagret</>
            ) : savingCredentials ? 'Lagrer...' : 'Lagre tilkoblingsinfo'}
          </Button>
        </div>

        {/* Seksjon 2: Hent moduler */}
        <div className="bg-white rounded-xl border border-[#D4E0CC] shadow-sm p-4 space-y-4">
          <h2 className="text-sm font-semibold text-[#2D5016]">Moduler</h2>
          <p className="text-xs text-[#8FA882]">
            Hent tilgjengelige moduler fra kontoen din for å finne riktig Module ID til hver lokasjon.
          </p>

          {modulesError && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {modulesError}
            </p>
          )}

          {stations.length > 0 && (
            <div className="space-y-4">
              {stations.map((station) => (
                <div key={station.deviceId} className="space-y-2">
                  <p className="text-xs font-semibold text-[#8FA882] uppercase tracking-wide">
                    {station.stationName}
                  </p>

                  {/* Base station */}
                  <div className="flex items-center justify-between bg-[#F0F4EC] rounded-lg px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#2D5016] truncate">{station.baseName}</p>
                      <p className="text-xs text-[#8FA882] font-mono">{station.deviceId}</p>
                      <p className="text-xs text-[#8FA882]">Basestasjon (inne)</p>
                    </div>
                    <button
                      onClick={() => copyToClipboard(station.deviceId)}
                      className="ml-2 p-1.5 rounded hover:bg-[#D4E0CC] text-[#8FA882] hover:text-[#2D5016] transition-colors shrink-0"
                      title="Kopier ID"
                    >
                      {copiedId === station.deviceId ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                    </button>
                  </div>

                  {/* Sub-modules */}
                  {station.modules.map((mod) => (
                    <div key={mod.id} className="flex items-center justify-between bg-[#F0F4EC] rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#2D5016] truncate">{mod.name}</p>
                        <p className="text-xs text-[#8FA882] font-mono">{mod.id}</p>
                        <p className="text-xs text-[#8FA882]">{MODULE_TYPE_LABELS[mod.type] ?? mod.type}</p>
                      </div>
                      <button
                        onClick={() => copyToClipboard(mod.id)}
                        className="ml-2 p-1.5 rounded hover:bg-[#D4E0CC] text-[#8FA882] hover:text-[#2D5016] transition-colors shrink-0"
                        title="Kopier ID"
                      >
                        {copiedId === mod.id ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          <Button
            onClick={handleFetchModules}
            disabled={fetchingModules}
            className="w-full bg-[#7BAE4F] hover:bg-[#7BAE4F]/90 text-white"
          >
            <RefreshCw size={14} className={`mr-1.5 ${fetchingModules ? 'animate-spin' : ''}`} />
            {fetchingModules ? 'Henter...' : stations.length > 0 ? 'Oppdater moduler' : 'Hent moduler'}
          </Button>
        </div>

        {/* Seksjon 3: Module ID per lokasjon */}
        <div className="bg-white rounded-xl border border-[#D4E0CC] shadow-sm p-4 space-y-4">
          <h2 className="text-sm font-semibold text-[#2D5016]">Koblede moduler per lokasjon</h2>

          {locations.length === 0 && (
            <p className="text-sm text-[#8FA882]">
              Ingen lokasjoner er lagt til ennå. Gå til «Lokasjoner og soner» for å opprette lokasjoner.
            </p>
          )}

          {locations.map((loc) => (
            <div key={loc.id} className="space-y-2 border-t border-[#D4E0CC] pt-3 first:border-t-0 first:pt-0">
              <p className="text-sm font-medium text-[#2D5016]">{loc.name}</p>
              <div className="space-y-1.5">
                <Label htmlFor={`module-${loc.id}`}>Module ID</Label>
                <Input
                  id={`module-${loc.id}`}
                  placeholder="Lim inn fra listen over"
                  value={moduleIds[loc.id] ?? ''}
                  onChange={(e) => setModuleIds((prev) => ({ ...prev, [loc.id]: e.target.value }))}
                  className="font-mono text-sm"
                />
              </div>
              <Button
                size="sm"
                onClick={() => saveModuleId(loc.id)}
                disabled={savingLocation === loc.id}
                className="bg-[#2D5016] hover:bg-[#2D5016]/90 text-white"
              >
                {savedLocation === loc.id ? (
                  <><Check size={13} className="mr-1" /> Lagret</>
                ) : savingLocation === loc.id ? 'Lagrer...' : 'Lagre'}
              </Button>
            </div>
          ))}
        </div>

        {/* Seksjon 4: Temperaturdata */}
        <div className="bg-white rounded-xl border border-[#D4E0CC] shadow-sm p-4 space-y-4">
          <h2 className="text-sm font-semibold text-[#2D5016]">Temperaturdata</h2>

          {fetchError && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {fetchError}
            </p>
          )}

          {locations.filter((l) => l.netatmoModuleId?.trim()).map((loc) => {
            const moduleId = loc.netatmoModuleId!;
            const cache = caches[moduleId];
            return (
              <div key={loc.id} className="border-t border-[#D4E0CC] pt-3 first:border-t-0 first:pt-0 space-y-1">
                <p className="text-sm font-medium text-[#2D5016]">{loc.name}</p>
                {cache ? (
                  <>
                    <p className="text-xs text-[#8FA882]">
                      Sist hentet: {new Date(cache.fetchedAt).toLocaleString('nb-NO')}
                    </p>
                    <div className="flex gap-4 mt-1">
                      <div className="text-sm">
                        <span className="text-[#8FA882]">Sommer (mai–sept): </span>
                        <span className="font-semibold text-[#2D5016]">{cache.summerAvg} °C</span>
                      </div>
                      <div className="text-sm">
                        <span className="text-[#8FA882]">Vinter (okt–apr): </span>
                        <span className="font-semibold text-[#2D5016]">{cache.winterAvg} °C</span>
                      </div>
                    </div>
                    <p className="text-xs text-[#8FA882]">{cache.daily.length} dagsmålinger hentet</p>
                  </>
                ) : (
                  <p className="text-xs text-[#8FA882]">Ingen data hentet ennå.</p>
                )}
              </div>
            );
          })}

          {locations.filter((l) => l.netatmoModuleId?.trim()).length === 0 && (
            <p className="text-sm text-[#8FA882]">Ingen lokasjoner har Module ID konfigurert ennå.</p>
          )}

          <Button
            onClick={refreshAll}
            disabled={fetching}
            className="w-full bg-[#7BAE4F] hover:bg-[#7BAE4F]/90 text-white"
          >
            <RefreshCw size={14} className={`mr-1.5 ${fetching ? 'animate-spin' : ''}`} />
            {fetching ? 'Henter data...' : 'Oppdater temperaturdata'}
          </Button>
        </div>
      </div>
    </>
  );
}
