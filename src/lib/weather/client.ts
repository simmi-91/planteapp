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
  const res = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
  if (!res.ok) throw new Error('Værvarsling feilet');
  return res.json();
}
