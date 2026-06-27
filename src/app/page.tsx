'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Leaf, Plus, ChevronDown, ChevronUp, Droplets, Flower2, Layers } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { TaskSection } from '@/components/tasks/TaskSection';
import { PotFertilizingGroup } from '@/components/tasks/PotFertilizingGroup';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { toISODate, addDays, fromISODate, formatDayLabel, formatFullNorwegianDate, getNorwegianSeason, getISOWeek } from '@/lib/utils/dates';
import { callGemini } from '@/lib/gemini/client';
import { buildSeasonalTipPrompt } from '@/lib/gemini/prompts';
import { fetchWeatherForecast, weatherEmoji, DayForecast } from '@/lib/weather/client';
import { CareTask, Plant, TaskType } from '@/lib/types';
import { TaskCard } from '@/components/tasks/TaskCard';
import { VacationSection } from '@/components/tasks/VacationSection';

type Tab = 'idag' | 'kommende';

type TaskWithPlant = CareTask & {
  plant: Plant;
  locationName: string;
  zoneName: string;
  potName?: string;
};

export default function HjemPage() {
  const [activeTab, setActiveTab] = useState<Tab>('idag');
  const [seasonalTip, setSeasonalTip] = useState<string | null>(null);
  const [weather, setWeather] = useState<DayForecast[] | null>(null);
  const [fertOpen, setFertOpen] = useState(false);
  const fertAutoOpened = useRef(false);

  const plants = usePlantsStore((s) => s.plants);
  const { tasks, completeTask, snoozeTask, uncompleteTask } = useTasksStore();
  const { locations, pots, fertilizers, settings } = useSettingsStore();

  const today = new Date();
  const todayISO = toISODate(today);
  const seasonKey = `seasonal-tip-${today.getFullYear()}-${getNorwegianSeason(today).toLowerCase().replace(/\s+/g, '-')}`;

  const weatherCacheKey = `weather-forecast-${settings.city}-${todayISO}`;

  useEffect(() => {
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith('weather-forecast-') && key !== weatherCacheKey) stale.push(key);
      if (key.startsWith('seasonal-tip-') && key !== seasonKey) stale.push(key);
    }
    stale.forEach((k) => localStorage.removeItem(k));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!settings.city) return;
    const cachedWeather = localStorage.getItem(weatherCacheKey);
    if (cachedWeather) {
      try { setWeather(JSON.parse(cachedWeather)); } catch { /* ignore */ }
      return;
    }
    fetchWeatherForecast(settings.city)
      .then((days) => {
        localStorage.setItem(weatherCacheKey, JSON.stringify(days));
        setWeather(days);
      })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weatherCacheKey, settings.city]);

  useEffect(() => {
    if (!settings.geminiModel || !plants.length) return;
    const cached = localStorage.getItem(seasonKey);
    if (cached) {
      setSeasonalTip(cached);
      return;
    }

    const outdoor = plants.filter((p) => locations.find((l) => l.id === p.locationId)?.isOutdoor);
    const indoor = plants.filter((p) => !locations.find((l) => l.id === p.locationId)?.isOutdoor);
    const summarize = (ps: Plant[]) =>
      ps.map((p) => p.commonName ?? p.name).join(', ');
    const plantSummary = [
      outdoor.length ? `Ute: ${summarize(outdoor)}` : '',
      indoor.length ? `Inne: ${summarize(indoor)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const cachedWeatherRaw = localStorage.getItem(weatherCacheKey);
    let weatherForecast: string | undefined;
    if (cachedWeatherRaw) {
      try {
        const days: DayForecast[] = JSON.parse(cachedWeatherRaw);
        const DAY_ABBR = ['sø', 'ma', 'ti', 'on', 'to', 'fr', 'lø'];
        weatherForecast = days
          .map((d) => {
            const abbr = DAY_ABBR[new Date(d.date).getDay()];
            return `${abbr} ${weatherEmoji(d.weatherCode)} ${d.tempMax}°`;
          })
          .join(', ');
      } catch { /* ignore */ }
    }

    callGemini(
      buildSeasonalTipPrompt({
        date: formatFullNorwegianDate(today),
        season: getNorwegianSeason(today),
        week: getISOWeek(today),
        city: settings.city,
        plantSummary,
        weatherForecast,
      }),
      settings.geminiModel
    )
      .then((text) => {
        const tip = text.trim();
        localStorage.setItem(seasonKey, tip);
        setSeasonalTip(tip);
      })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasonKey, settings.geminiModel, settings.city, plants.length]);

  useEffect(() => {
    if (!fertAutoOpened.current) {
      const hasUncompletedFertToday = tasks.some(
        (t) =>
          !t.completedAt &&
          t.type === 'gjødsling' &&
          t.dueDate <= todayISO &&
          (!t.snoozedUntil || t.snoozedUntil <= todayISO)
      );
      if (hasUncompletedFertToday) {
        setFertOpen(true);
        fertAutoOpened.current = true;
      }
    }
  }, [tasks, todayISO]);

  function resolveTask(task: CareTask): TaskWithPlant | null {
    const plant = plants.find((p) => p.id === task.plantId);
    if (!plant) return null;
    const location = locations.find((l) => l.id === plant.locationId);
    const zone = location?.zones.find((z) => z.id === plant.zoneId);
    const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
    return {
      ...task,
      plant,
      locationName: location?.name ?? '',
      zoneName: zone?.name ?? '',
      potName: pot?.name,
    };
  }

  // Today's tasks: due today (incl. overdue), not snoozed, OR completed today
  // For uncompleted tasks, only the oldest per (plantId, type) is shown.
  // Sorted: uncompleted first, then location → zone → pot within each group
  const todayTasksRaw: TaskWithPlant[] = tasks
    .filter((t) => {
      if (t.snoozedUntil && t.snoozedUntil > todayISO) return false;
      if (t.completedAt) return t.completedAt.slice(0, 10) === todayISO;
      return t.dueDate <= todayISO;
    })
    .map(resolveTask)
    .filter((t): t is TaskWithPlant => t !== null);

  // Deduplicate uncompleted tasks: keep only the oldest per (plantId, type)
  const oldestOpen = new Map<string, TaskWithPlant>();
  for (const t of todayTasksRaw) {
    if (t.completedAt) continue;
    const key = `${t.plantId}-${t.type}`;
    const existing = oldestOpen.get(key);
    if (!existing || t.dueDate < existing.dueDate) oldestOpen.set(key, t);
  }
  const todayTasks: TaskWithPlant[] = [
    ...todayTasksRaw.filter((t) => !t.completedAt && oldestOpen.get(`${t.plantId}-${t.type}`)?.id === t.id),
    ...todayTasksRaw.filter((t) => !!t.completedAt),
  ].sort((a, b) => {
      const aComp = a.completedAt ? 1 : 0;
      const bComp = b.completedAt ? 1 : 0;
      if (aComp !== bComp) return aComp - bComp;
      const loc = a.locationName.localeCompare(b.locationName, 'nb');
      if (loc !== 0) return loc;
      const zone = a.zoneName.localeCompare(b.zoneName, 'nb');
      if (zone !== 0) return zone;
      return (a.potName ?? '').localeCompare(b.potName ?? '', 'nb');
    });

  function isVacationWatering(t: TaskWithPlant): boolean {
    if (t.plant.potId) return pots.find((p) => p.id === t.plant.potId)?.onVacation ?? false;
    return t.plant.onVacation ?? false;
  }

  const allFertilizingTasks = todayTasks.filter((t) => t.type === 'gjødsling');
  const allWateringTasks = todayTasks.filter((t) => t.type === 'vanning');
  const vacationWatering = allWateringTasks.filter(isVacationWatering);
  const wateringTasks = allWateringTasks.filter((t) => !isVacationWatering(t));
  const otherTasks = todayTasks.filter(
    (t) => t.type !== 'gjødsling' && t.type !== 'vanning'
  );

  // Group uncompleted fertilizing tasks by potId for multi-plant pot cards
  const uncompletedFertilizing = allFertilizingTasks.filter((t) => !t.completedAt);
  const completedFertilizing = allFertilizingTasks.filter((t) => !!t.completedAt);

  // Build pot groups: potId → tasks (only pots with 2+ plants get grouped)
  const potGroups = new Map<string, typeof uncompletedFertilizing>();
  const soloFertilizing: typeof uncompletedFertilizing = [];

  for (const task of uncompletedFertilizing) {
    const pid = task.plant.potId;
    if (!pid) {
      soloFertilizing.push(task);
      continue;
    }
    if (!potGroups.has(pid)) potGroups.set(pid, []);
    potGroups.get(pid)!.push(task);
  }

  // Move single-plant pots out of groups into solos
  for (const [pid, groupTasks] of potGroups) {
    if (groupTasks.length < 2) {
      soloFertilizing.push(...groupTasks);
      potGroups.delete(pid);
    }
  }

  // Sort solos same as todayTasks (already sorted, just filter)
  // potGroups: sort by first task's location → zone → pot
  const sortedPotGroups = [...potGroups.entries()].sort(([, a], [, b]) => {
    const fa = a[0], fb = b[0];
    const loc = fa.locationName.localeCompare(fb.locationName, 'nb');
    if (loc !== 0) return loc;
    const zone = fa.zoneName.localeCompare(fb.zoneName, 'nb');
    if (zone !== 0) return zone;
    return (fa.potName ?? '').localeCompare(fb.potName ?? '', 'nb');
  });

  async function handleComplete(taskId: string, note?: string, fertilizerUsed?: string, date?: string) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const plant = plants.find((p) => p.id === task.plantId);
    if (!plant) return;
    await completeTask(taskId, plant, note, fertilizerUsed, date);
  }

  function handleSnooze(taskId: string, days: number, note?: string) {
    snoozeTask(taskId, days, note);
  }

  async function handleUncomplete(taskId: string) {
    await uncompleteTask(taskId);
  }

  // Upcoming tasks: next 7 days (excluding today), not completed, not snoozed
  const upcomingDays: { date: string; label: string; tasks: TaskWithPlant[] }[] = [];
  for (let i = 1; i <= 7; i++) {
    const date = toISODate(addDays(today, i));
    const dayTasks = tasks
      .filter((t) => {
        if (t.completedAt) return false;
        if (t.snoozedUntil && t.snoozedUntil > date) return false;
        const effectiveDate = t.snoozedUntil && t.snoozedUntil > t.dueDate ? t.snoozedUntil : t.dueDate;
        return effectiveDate === date;
      })
      .map(resolveTask)
      .filter((t): t is TaskWithPlant => t !== null)
      .filter((t) => t.type !== 'vanning' || !isVacationWatering(t));

    if (dayTasks.length > 0) {
      const dateObj = fromISODate(date);
      upcomingDays.push({
        date,
        label: formatDayLabel(dateObj, today),
        tasks: dayTasks,
      });
    }
  }

  const TASK_LABELS: Record<TaskType, string> = {
    vanning: 'Vanning',
    gjødsling: 'Gjødsling',
    ompotting: 'Ompotting',
    hypping: 'Hypping',
    sprøyting: 'Sprøyting',
    beskjæring: 'Beskjæring',
  };

  const TASK_BADGE_STYLES: Record<TaskType, string> = {
    vanning: 'bg-blue-100 text-blue-700',
    gjødsling: 'bg-yellow-100 text-yellow-700',
    ompotting: 'bg-orange-100 text-orange-700',
    hypping: 'bg-amber-100 text-amber-700',
    sprøyting: 'bg-cyan-100 text-cyan-700',
    beskjæring: 'bg-lime-100 text-lime-700',
  };

  return (
    <>
      <PageHeader title="Hjem" />

      <div className="px-4 pt-4 pb-24">
        {/* Date + season + weather row + AI seasonal tip */}
        <div className="mb-4 text-center">
          <p className="text-xs text-[#8FA882]">
            {formatFullNorwegianDate(today)} · uke {getISOWeek(today)} · {getNorwegianSeason(today)}
          </p>
          {weather && weather.length > 0 && (() => {
            const DAY_ABBR = ['sø', 'ma', 'ti', 'on', 'to', 'fr', 'lø'];
            const DAY_FULL = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
            return (
              <div aria-label="Værvarsel" className="mt-2 flex justify-center gap-0">
                {weather.map((d) => (
                  <div
                    key={d.date}
                    className="flex flex-col items-center w-9"
                    title={`${DAY_FULL[new Date(d.date).getDay()]}, maks ${d.tempMax}°C`}
                  >
                    <span className="text-[10px] text-[#8FA882] leading-tight">
                      {DAY_ABBR[new Date(d.date).getDay()]}
                    </span>
                    <span className="text-base leading-tight" aria-hidden="true">{weatherEmoji(d.weatherCode)}</span>
                    <span className="text-[10px] text-[#8FA882] leading-tight">{d.tempMax}°</span>
                  </div>
                ))}
              </div>
            );
          })()}
          {seasonalTip && (
            <p className="text-xs text-[#8FA882] italic mt-2 max-w-xs mx-auto leading-relaxed">
              {seasonalTip}
            </p>
          )}
        </div>

        {/* Tab switcher */}
        <div role="tablist" className="flex gap-1 bg-[#E8F0E0] rounded-full p-1 mb-4">
          {(['idag', 'kommende'] as Tab[]).map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-1.5 text-sm font-medium rounded-full transition-colors ${
                activeTab === tab
                  ? 'bg-[#2D5016] text-white'
                  : 'text-[#8FA882] hover:text-[#2D5016]'
              }`}
            >
              {tab === 'idag' ? 'I dag' : 'Kommende'}
            </button>
          ))}
        </div>

        {activeTab === 'idag' && (
          <>
            {todayTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Leaf size={40} className="text-[#7BAE4F]" />
                <p className="text-[#8FA882] text-center">Ingen gjøremål for i dag</p>
              </div>
            ) : (
              <>
                {(sortedPotGroups.length > 0 || soloFertilizing.length > 0 || completedFertilizing.length > 0) && (
                  <div className="mb-4">
                    <button
                      className="flex items-center gap-2 w-full text-left mb-2 px-1"
                      aria-expanded={fertOpen}
                      aria-controls="fert-section"
                      onClick={() => setFertOpen((o) => !o)}
                    >
                      <Flower2 size={14} aria-hidden="true" className="text-yellow-500 shrink-0" />
                      <h2 className="text-sm font-bold text-[#2D5016] flex-1">
                        Gjødsling
                        {uncompletedFertilizing.length > 0 && (
                          <span className="font-normal text-[#8FA882] ml-1">
                            ({uncompletedFertilizing.length})
                          </span>
                        )}
                      </h2>
                      {fertOpen ? (
                        <ChevronUp size={14} aria-hidden="true" className="text-[#8FA882]" />
                      ) : (
                        <ChevronDown size={14} aria-hidden="true" className="text-[#8FA882]" />
                      )}
                    </button>
                    {fertOpen && (<div id="fert-section" className="flex flex-col gap-2">
                      {sortedPotGroups.map(([potId, groupTasks]) => (
                        <PotFertilizingGroup
                          key={potId}
                          tasks={groupTasks}
                          fertilizers={fertilizers}
                          snoozeDefaultDays={settings.snoozeDefaultDays}
                          onComplete={handleComplete}
                          onSnooze={handleSnooze}
                        />
                      ))}
                      {soloFertilizing.map((t) => (
                        <TaskCard
                          key={t.id}
                          task={t}
                          plant={t.plant}
                          locationName={t.locationName}
                          zoneName={t.zoneName}
                          potName={t.potName}
                          fertilizers={fertilizers}
                          snoozeDefaultDays={settings.snoozeDefaultDays}
                          hideBadge
                          onComplete={handleComplete}
                          onSnooze={handleSnooze}
                          onUncomplete={handleUncomplete}
                        />
                      ))}
                      {completedFertilizing.map((t) => (
                        <TaskCard
                          key={t.id}
                          task={t}
                          plant={t.plant}
                          locationName={t.locationName}
                          zoneName={t.zoneName}
                          potName={t.potName}
                          fertilizers={fertilizers}
                          snoozeDefaultDays={settings.snoozeDefaultDays}
                          hideBadge
                          onComplete={handleComplete}
                          onSnooze={handleSnooze}
                          onUncomplete={handleUncomplete}
                        />
                      ))}
                    </div>)}
                  </div>
                )}
                <TaskSection
                  title="Vanning"
                  icon={Droplets}
                  iconClassName="text-blue-500"
                  tasks={wateringTasks}
                  fertilizers={fertilizers}
                  snoozeDefaultDays={settings.snoozeDefaultDays}
                  hideBadge
                  onComplete={handleComplete}
                  onSnooze={handleSnooze}
                  onUncomplete={handleUncomplete}
                />
                <VacationSection tasks={vacationWatering} />
                <TaskSection
                  title="Annet"
                  icon={Layers}
                  tasks={otherTasks}
                  fertilizers={fertilizers}
                  snoozeDefaultDays={settings.snoozeDefaultDays}
                  onComplete={handleComplete}
                  onSnooze={handleSnooze}
                  onUncomplete={handleUncomplete}
                />
              </>
            )}
          </>
        )}

        {activeTab === 'kommende' && (
          <>
            {upcomingDays.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Leaf size={40} className="text-[#7BAE4F]" />
                <p className="text-[#8FA882] text-center">Ingen kommende gjøremål de neste 7 dagene</p>
              </div>
            ) : (
              upcomingDays.map(({ date, label, tasks: dayTasks }) => (
                <div key={date} className="mb-5">
                  <h2 className="text-sm font-bold text-[#2D5016] mb-2 px-1">{label}</h2>
                  <div className="flex flex-col gap-2">
                    {dayTasks.map((t) => (
                      <Link
                        key={t.id}
                        href={`/planter/${t.plant.id}`}
                        className="flex items-center gap-3 bg-white rounded-xl border border-[#D4E0CC] px-3 py-2.5 active:bg-[#E8F0E0] transition-colors"
                      >
                        <div className="flex-shrink-0 w-8 h-8 rounded-full overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
                          {t.plant.photo ? (
                            <img
                              src={t.plant.photo}
                              alt={t.plant.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Leaf size={16} className="text-[#7BAE4F]" />
                          )}
                        </div>
                        <p className="flex-1 text-sm font-medium text-[#2D5016] truncate">
                          {t.plant.commonName ?? t.plant.name}
                        </p>
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-medium ${TASK_BADGE_STYLES[t.type]}`}
                        >
                          {TASK_LABELS[t.type]}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>

      {/* FAB */}
      <Link
        href="/planter/ny"
        className="fixed bottom-20 right-4 w-14 h-14 bg-[#2D5016] text-white rounded-full flex items-center justify-center shadow-lg hover:bg-[#2D5016]/80 transition-colors z-40"
        aria-label="Legg til ny plante"
      >
        <Plus size={24} />
      </Link>
    </>
  );
}
