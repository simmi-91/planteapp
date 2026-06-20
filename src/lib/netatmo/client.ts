const NETATMO_API = 'https://api.netatmo.com';

export interface NetatmoModule {
  id: string;
  name: string;
  type: string;
}

export interface NetatmoStation {
  deviceId: string;
  stationName: string;
  baseName: string;
  modules: NetatmoModule[];
}

export async function fetchStationsData(accessToken: string): Promise<NetatmoStation[]> {
  const res = await fetch(`${NETATMO_API}/api/getstationsdata`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      accept: 'application/json',
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Netatmo API-feil: ${res.status} ${text}`);
  }

  const json = await res.json() as {
    body: {
      devices: Array<{
        _id: string;
        station_name: string;
        module_name: string;
        modules: Array<{ _id: string; module_name: string; type: string }>;
      }>;
    };
  };

  return json.body.devices.map((device) => ({
    deviceId: device._id,
    stationName: device.station_name,
    baseName: device.module_name,
    modules: device.modules.map((m) => ({
      id: m._id,
      name: m.module_name,
      type: m.type,
    })),
  }));
}

export interface NetatmoMeasure {
  date: string;     // ISO date
  minTemp: number;
  maxTemp: number;
  avgTemp: number;
}

export interface ModuleTemperatureCache {
  moduleId: string;
  fetchedAt: string;
  summerAvg: number;   // gjennomsnitt mai–sept (måned 5–9)
  winterAvg: number;   // gjennomsnitt okt–apr (måned 10–4)
  daily: NetatmoMeasure[];
}

function computeSeasonalAvgs(daily: NetatmoMeasure[]): { summerAvg: number; winterAvg: number } {
  const summerMonths = [5, 6, 7, 8, 9];
  const summerDays = daily.filter((d) => {
    const month = new Date(d.date).getMonth() + 1;
    return summerMonths.includes(month);
  });
  const winterDays = daily.filter((d) => {
    const month = new Date(d.date).getMonth() + 1;
    return !summerMonths.includes(month);
  });

  const avg = (days: NetatmoMeasure[]) => {
    if (days.length === 0) return 0;
    return days.reduce((sum, d) => sum + d.avgTemp, 0) / days.length;
  };

  return {
    summerAvg: Math.round(avg(summerDays) * 10) / 10,
    winterAvg: Math.round(avg(winterDays) * 10) / 10,
  };
}

export async function fetchModuleTemperatures(
  accessToken: string,
  deviceId: string,
  moduleId: string
): Promise<ModuleTemperatureCache> {
  const now = Math.floor(Date.now() / 1000);
  const twelveMonthsAgo = now - 365 * 24 * 60 * 60;

  const params = new URLSearchParams({
    device_id: deviceId,
    module_id: moduleId,
    scale: '1day',
    type: 'min_temp,max_temp',
    date_begin: String(twelveMonthsAgo),
    optimize: 'false',
  });

  const res = await fetch(`${NETATMO_API}/api/getmeasure?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Netatmo API-feil: ${res.status} ${text}`);
  }

  const json = await res.json() as { body: Record<string, [number, number]> };

  const daily: NetatmoMeasure[] = Object.entries(json.body).map(([timestamp, values]) => {
    const minTemp = values[0];
    const maxTemp = values[1];
    const avgTemp = (minTemp + maxTemp) / 2;
    const date = new Date(Number(timestamp) * 1000).toISOString().slice(0, 10);
    return { date, minTemp, maxTemp, avgTemp };
  });

  daily.sort((a, b) => a.date.localeCompare(b.date));

  const { summerAvg, winterAvg } = computeSeasonalAvgs(daily);

  return {
    moduleId,
    fetchedAt: new Date().toISOString(),
    summerAvg,
    winterAvg,
    daily,
  };
}
