import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Droplets, MapPin, Snowflake } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ActionRow } from '../components';
import { temp1, useMeasured } from '../lib/climate';
import { capitalize, daysBetween, relativeDay, undoEvents, useCompleteTasks } from '../lib/tasks';
import { deg, symbolInfo, useWeather, type DayWeather } from '../lib/weather';

const KEY = 'planteapp.weather.open';
const readOpen = () => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};

const mm = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} mm`;

/** Værkort øverst på I dag: i dag og tre dager frem, frostvarsel og regnforslag */
export function WeatherCard({ today, showToast }: { today: string; showToast: (message: string, onUndo?: () => Promise<void>) => void }) {
  const weather = useWeather();
  const complete = useCompleteTasks();
  const qc = useQueryClient();
  const measuredData = useMeasured().data;
  const measured = measuredData?.places ?? [];
  const [open, setOpen] = useState(readOpen);

  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(KEY, open ? '0' : '1');
    } catch {
      // uten lagring huskes valget bare så lenge siden er åpen
    }
  };

  const data = weather.data;
  if (weather.isPending) return <div className="h-16 animate-pulse rounded-3xl bg-surface" />;
  if (weather.isError || !data) return null; // været er et tillegg: ingen feilboks på I dag

  if (data.unset) {
    return (
      <Link to="/innstillinger" className="flex min-h-14 items-center gap-3 rounded-3xl bg-surface p-4">
        <MapPin size={20} aria-hidden className="shrink-0 text-subtle" />
        <span className="flex-1 font-medium">Legg til sted for værvarsel</span>
      </Link>
    );
  }

  const [now, ...rest] = data.days;
  const skippable = data.rain.skippable;
  const skipPlants = new Set(skippable.map((s) => s.plantId)).size;
  const showRain = data.rain.next24hMm >= 5 && skipPlants > 0;
  const NowIcon = symbolInfo(now?.symbol ?? null).icon;

  function skip() {
    complete.mutate(
      { items: skippable.map((s) => ({ scheduleId: s.scheduleId })), outcome: 'hoppet-over' },
      {
        onSuccess: ({ eventIds }) => {
          void qc.invalidateQueries({ queryKey: ['weather'] });
          showToast(`Vanning hoppet over for ${skipPlants} ${skipPlants === 1 ? 'plante' : 'planter'}`, async () => {
            await undoEvents(qc, eventIds);
            await qc.invalidateQueries({ queryKey: ['weather'] });
          });
        },
        onError: () => showToast('Kunne ikke lagre. Prøv igjen.'),
      },
    );
  }

  const frostIds = measuredData?.frost?.locationIds ?? [];
  const measuredFrost = measured.filter((m) => frostIds.includes(m.locationId) && m.minTempToday != null);

  return (
    <div className="space-y-2">
      {measuredFrost.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-3xl bg-alert-bg p-4 text-alert">
          <Snowflake size={20} aria-hidden className="mt-0.5 shrink-0" />
          <div className="font-medium">
            <p>{measuredData?.frost?.severe ? 'Streng frost målt i natt' : 'Frost målt i natt'}</p>
            {measuredFrost.map((m) => (
              <p key={m.locationId} className="text-sm font-normal">
                {m.name} målte {temp1(m.minTempToday!)} °C. Ta med eller dekk til plantene som ikke tåler frost.
              </p>
            ))}
          </div>
        </div>
      )}

      {data.frost && (
        <div role="alert" className="flex items-start gap-3 rounded-3xl bg-alert-bg p-4 text-alert">
          <Snowflake size={20} aria-hidden className="mt-0.5 shrink-0" />
          <p className="font-medium">{data.frost.text}</p>
        </div>
      )}

      {showRain && (
        <div className="rounded-3xl bg-surface p-4">
          <ActionRow
            actions={
              <button
                onClick={skip}
                disabled={complete.isPending}
                className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50"
              >
                Hopp over
              </button>
            }
          >
            <p className="flex items-start gap-2">
              <Droplets size={18} aria-hidden className="mt-0.5 shrink-0" />
              <span>
                Det ventes {mm(data.rain.next24hMm)} regn. Hopp over vanning for {skipPlants} regnutsatte{' '}
                {skipPlants === 1 ? 'uteplante' : 'uteplanter'}?
              </span>
            </p>
          </ActionRow>
        </div>
      )}

      <div className="rounded-3xl bg-surface p-4">
        <button
          onClick={toggle}
          aria-expanded={open}
          aria-label={open ? 'Skjul værvarsel' : 'Vis værvarsel'}
          className="flex w-full items-center gap-3 text-left"
        >
          <NowIcon size={28} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">
              {data.place ?? 'Været'}
              {now && (
                <span className="font-normal">
                  {' '}
                  · {deg(now.max)} / {deg(now.min)}
                </span>
              )}
            </span>
            {now && (
              <span className="block text-sm text-subtle">
                {symbolInfo(now.symbol).label}
                {now.precipMm >= 0.1 ? `, ${mm(now.precipMm)}` : ''}
              </span>
            )}
          </span>
          {open ? (
            <ChevronUp size={18} aria-hidden className="shrink-0 text-subtle" />
          ) : (
            <ChevronDown size={18} aria-hidden className="shrink-0 text-subtle" />
          )}
        </button>

        {open && (
          <>
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {rest.map((d) => (
                <Day key={d.date} day={d} today={today} />
              ))}
            </ul>
            {measured.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {measured.map((m) => (
                  <li key={m.locationId}>
                    {m.name}: {m.temperature != null ? `${temp1(m.temperature)} °C nå` : 'ingen måling nå'}
                    {m.minTempToday != null && `, laveste i natt ${temp1(m.minTempToday)} °C`} (målt)
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-subtle">Værdata: MET Norway</p>
          </>
        )}
      </div>
    </div>
  );
}

function Day({ day, today }: { day: DayWeather; today: string }) {
  const { icon: Icon, label } = symbolInfo(day.symbol);
  const name = daysBetween(today, day.date) === 1 ? 'I morgen' : capitalize(relativeDay(day.date, today, false));
  return (
    <li className="rounded-2xl bg-bg p-2 text-left text-sm">
      <p className="truncate font-medium">{name}</p>
      <p className="mt-1 flex items-center gap-1.5">
        <Icon size={20} aria-label={label} />
        <span>
          {deg(day.max)} <span className="text-subtle">{deg(day.min)}</span>
        </span>
      </p>
      {day.precipMm >= 0.1 && <p className="mt-0.5 text-xs text-subtle">{mm(day.precipMm)}</p>}
    </li>
  );
}
