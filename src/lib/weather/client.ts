export interface DayForecast {
  date: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
}

const WMO_EMOJI: [number, string][] = [
  [0, '☀️'],
  [1, '🌤️'],
  [2, '⛅'],
  [3, '☁️'],
  [48, '🌫️'],
  [55, '🌦️'],
  [67, '🌧️'],
  [77, '❄️'],
  [82, '🌧️'],
  [86, '❄️'],
  [99, '⛈️'],
];

export function weatherEmoji(code: number): string {
  for (const [threshold, emoji] of WMO_EMOJI) {
    if (code <= threshold) return emoji;
  }
  return '⛈️';
}

export async function fetchWeatherForecast(city: string): Promise<DayForecast[]> {
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=no&format=json`
  );
  if (!geoRes.ok) throw new Error('Geocoding feilet');
  const geoData = await geoRes.json();
  const loc = geoData.results?.[0];
  if (!loc) throw new Error(`Fant ikke koordinater for "${city}"`);

  const weatherRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Europe%2FOslo&forecast_days=7`
  );
  if (!weatherRes.ok) throw new Error('Værvarsling feilet');
  const data = await weatherRes.json();

  const { time, weather_code, temperature_2m_max, temperature_2m_min } = data.daily;
  return (time as string[]).map((date: string, i: number) => ({
    date,
    weatherCode: weather_code[i] as number,
    tempMax: Math.round(temperature_2m_max[i] as number),
    tempMin: Math.round(temperature_2m_min[i] as number),
  }));
}
