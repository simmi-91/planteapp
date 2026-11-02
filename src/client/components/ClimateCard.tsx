import { ChevronDown, ChevronUp, Thermometer } from 'lucide-react';
import { useState } from 'react';
import { bandPath, climateSummary, linePath, tempScale, xFor, yFor } from '../../shared/climateChart';
import { temp1, useLocationClimate, type ClimateDay } from '../lib/climate';
import { useNetatmoModules, useNetatmoStatus } from '../lib/netatmo';

const DAYS = 30;

/** Nåverdi fra stedets Netatmo-modul. Null uten tilkobling, uten modul eller uten svar. */
function useNow(moduleId: string | null | undefined) {
  const status = useNetatmoStatus();
  const modules = useNetatmoModules(!!moduleId && !!status.data?.connected);
  const m = moduleId ? modules.data?.find((x) => x.moduleId === moduleId.toLowerCase()) : undefined;
  if (!m || m.temperature == null) return null;
  return `nå ${temp1(m.temperature)} °C${m.humidity != null ? `, ${m.humidity} %` : ''}`;
}

/**
 * Klimakortet for ett sted. Vises bare når det finnes data.
 * variant «line»: én linje (plantesiden). variant «chart»: sammenleggbart kort med graf (innstillinger).
 */
export function ClimateCard({
  location,
  variant,
}: {
  location: { id: string; name: string; netatmoModuleId?: string | null };
  variant: 'chart' | 'line';
}) {
  const climate = useLocationClimate(location.id, DAYS);
  const now = useNow(location.netatmoModuleId);
  const [open, setOpen] = useState(false);

  const days = climate.data ?? [];
  const summary = climateSummary(days);
  if (!summary) return null;

  if (variant === 'line') {
    return (
      <p className="mt-3 text-sm text-subtle">
        <span className="font-medium">Klima i {location.name}:</span> {summary}
        {now && <span> · {now}</span>}
      </p>
    );
  }

  return (
    <div className="mt-3 border-t border-muted pt-2">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-11 w-full items-center gap-2 text-left">
        <Thermometer size={16} aria-hidden className="shrink-0 text-subtle" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Klima siste {DAYS} dager</span>
          <span className="block text-sm text-subtle">{summary}</span>
        </span>
        {open ? (
          <ChevronUp size={18} aria-hidden className="shrink-0 text-subtle" />
        ) : (
          <ChevronDown size={18} aria-hidden className="shrink-0 text-subtle" />
        )}
      </button>
      {open && (
        <div className="mt-1 space-y-2">
          {now && <p className="text-sm">Akkurat {now}</p>}
          <ClimateChart days={days} />
        </div>
      )}
    </div>
  );
}

const W = 320;
const PAD_L = 36;
const PLOT = W - PAD_L - 4;

/** Temperaturbånd (min–maks) med snittlinje, og fuktighet som egen linje under */
export function ClimateChart({ days }: { days: ClimateDay[] }) {
  const scale = tempScale(days);
  const n = days.length;
  const x = (i: number) => PAD_L + xFor(i, n, PLOT);
  const TH = 90;
  const y = (v: number) => 6 + yFor(v, scale ?? { lo: 0, hi: 1 }, TH);

  const hums = days.map((d) => d.humidityAvg);
  const hv = hums.filter((v): v is number => v != null);
  const hLo = hv.length ? Math.max(0, Math.floor(Math.min(...hv) / 10) * 10 - 10) : 0;
  const hHi = hv.length ? Math.min(100, Math.ceil(Math.max(...hv) / 10) * 10 + 10) : 100;
  const HH = 34;
  const hy = (v: number) => 122 + yFor(v, { lo: hLo, hi: hHi }, HH);
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  const short = (d?: string) => (d ? `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.` : '');

  return (
    <>
      <svg
        viewBox={`0 0 ${W} 174`}
        role="img"
        aria-label="Temperatur og luftfuktighet per dag"
        className="w-full text-subtle"
        style={{ fontSize: 9 }}
      >
        {scale && (
          <>
            <line x1={PAD_L} x2={W - 4} y1={y(scale.hi)} y2={y(scale.hi)} stroke="var(--color-muted)" />
            <line x1={PAD_L} x2={W - 4} y1={y(scale.lo)} y2={y(scale.lo)} stroke="var(--color-muted)" />
            {scale.lo < 0 && scale.hi > 0 && (
              <line x1={PAD_L} x2={W - 4} y1={y(0)} y2={y(0)} stroke="var(--color-alert)" strokeDasharray="3 3" opacity={0.7} />
            )}
            <text x={PAD_L - 4} y={y(scale.hi) + 3} textAnchor="end" fill="currentColor">
              {scale.hi}°
            </text>
            <text x={PAD_L - 4} y={y(scale.lo) + 3} textAnchor="end" fill="currentColor">
              {String(scale.lo).replace('-', '−')}°
            </text>
            <path d={bandPath(days, x, y)} fill="var(--color-accent)" stroke="var(--color-accent)" strokeWidth={1} strokeLinejoin="round" />
            <path
              d={linePath(
                days.map((d) => d.tempAvg),
                x,
                y,
              )}
              fill="none"
              stroke="var(--color-primary)"
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
          </>
        )}
        {hv.length > 0 && (
          <>
            <line x1={PAD_L} x2={W - 4} y1={hy(hHi)} y2={hy(hHi)} stroke="var(--color-muted)" />
            <line x1={PAD_L} x2={W - 4} y1={hy(hLo)} y2={hy(hLo)} stroke="var(--color-muted)" />
            <text x={PAD_L - 4} y={hy(hHi) + 3} textAnchor="end" fill="currentColor">
              {hHi} %
            </text>
            <text x={PAD_L - 4} y={hy(hLo) + 3} textAnchor="end" fill="currentColor">
              {hLo} %
            </text>
            <path
              d={linePath(hums, x, hy)}
              fill="none"
              stroke="var(--color-subtle)"
              strokeWidth={1.6}
              strokeDasharray="4 2"
              strokeLinejoin="round"
            />
          </>
        )}
        <text x={PAD_L} y={172} fill="currentColor">
          {short(first)}
        </text>
        <text x={W - 4} y={172} textAnchor="end" fill="currentColor">
          {short(last)}
        </text>
      </svg>
      <p className="text-xs text-subtle">Bånd: laveste–høyeste · tykk linje: snitt · stiplet: fuktighet</p>
    </>
  );
}
