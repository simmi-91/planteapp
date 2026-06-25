import { NextRequest } from 'next/server';
import type { DayForecast } from '@/lib/weather/client';

const NORDIC = new Set(['NO', 'SE', 'DK', 'FI', 'IS']);
const USER_AGENT = 'planteapp/1.0 github.com/elinsimenstad contact:elin91sim@gmail.com';

async function geocode(city: string): Promise<{ lat: number; lon: number; country: string }> {
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=no&format=json`
  );
  if (!res.ok) throw new Error('Geocoding feilet');
  const data = await res.json();
  const loc = data.results?.[0];
  if (!loc) throw new Error(`Fant ikke koordinater for "${city}"`);
  return { lat: loc.latitude as number, lon: loc.longitude as number, country: (loc.country_code as string).toUpperCase() };
}

function metNoSymbolToWmo(symbol: string): number {
  const base = symbol.replace(/_(day|night|polartwilight)$/, '');
  if (base === 'clearsky') return 0;
  if (base === 'fair') return 1;
  if (base === 'partlycloudy') return 2;
  if (base === 'cloudy') return 3;
  if (base === 'fog') return 45;
  if (base.includes('thunder')) return 95;
  if (base.includes('heavysnow') || base.includes('snowshowers')) return 86;
  if (base.includes('snow')) return 77;
  if (base.includes('sleet')) return 67;
  if (base.includes('heavyrain') || base.includes('rainshowers')) return 82;
  if (base.includes('rain') || base.includes('drizzle')) return 55;
  return 3;
}

async function fetchMetNo(lat: number, lon: number): Promise<DayForecast[]> {
  const res = await fetch(
    `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`,
    { headers: { 'User-Agent': USER_AGENT } }
  );
  if (!res.ok) throw new Error(`Met.no feilet: ${res.status}`);
  const data = await res.json();

  type Entry = {
    time: string;
    data: {
      instant: { details: { air_temperature: number } };
      next_6_hours?: { summary: { symbol_code: string } };
      next_12_hours?: { summary: { symbol_code: string } };
    };
  };

  const timeseries: Entry[] = data.properties.timeseries;

  const byDate = new Map<string, { temps: number[]; noonSymbol: string | null }>();

  for (const entry of timeseries) {
    const t = new Date(entry.time);
    const date = entry.time.slice(0, 10);
    const hour = t.getUTCHours();
    const temp = entry.data.instant.details.air_temperature;

    if (!byDate.has(date)) byDate.set(date, { temps: [], noonSymbol: null });
    const day = byDate.get(date)!;
    day.temps.push(temp);

    const symbol =
      entry.data.next_6_hours?.summary.symbol_code ??
      entry.data.next_12_hours?.summary.symbol_code ??
      null;

    if (symbol && (day.noonSymbol === null || (hour >= 10 && hour <= 14))) {
      day.noonSymbol = symbol;
    }
  }

  return Array.from(byDate.entries())
    .slice(0, 7)
    .map(([date, { temps, noonSymbol }]) => ({
      date,
      weatherCode: noonSymbol ? metNoSymbolToWmo(noonSymbol) : 3,
      tempMax: Math.round(Math.max(...temps)),
      tempMin: Math.round(Math.min(...temps)),
    }));
}

async function fetchOpenMeteo(lat: number, lon: number): Promise<DayForecast[]> {
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Europe%2FOslo&forecast_days=7`
  );
  if (!res.ok) throw new Error('Open-Meteo feilet');
  const data = await res.json();
  const { time, weather_code, temperature_2m_max, temperature_2m_min } = data.daily;
  return (time as string[]).map((date: string, i: number) => ({
    date,
    weatherCode: weather_code[i] as number,
    tempMax: Math.round(temperature_2m_max[i] as number),
    tempMin: Math.round(temperature_2m_min[i] as number),
  }));
}

export async function GET(req: NextRequest) {
  const city = req.nextUrl.searchParams.get('city');
  if (!city) return Response.json({ error: 'Mangler city-parameter' }, { status: 400 });

  try {
    const { lat, lon, country } = await geocode(city);
    const days = NORDIC.has(country)
      ? await fetchMetNo(lat, lon)
      : await fetchOpenMeteo(lat, lon);
    return Response.json(days);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ukjent feil';
    return Response.json({ error: message }, { status: 500 });
  }
}
