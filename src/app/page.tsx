"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
    Leaf,
    Plus,
    ChevronDown,
    ChevronUp,
    Droplets,
    Flower2,
    Layers,
    SlidersHorizontal,
    Check,
    FlowerIcon,
    MapPin,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { TaskSection } from "@/components/tasks/TaskSection";
import { PotFertilizingGroup } from "@/components/tasks/PotFertilizingGroup";
import { usePlantsStore } from "@/lib/store/plantsStore";
import { useTasksStore } from "@/lib/store/tasksStore";
import { useSettingsStore } from "@/lib/store/settingsStore";
import {
    toISODate,
    addDays,
    fromISODate,
    formatDayLabel,
    formatFullNorwegianDate,
    getNorwegianSeason,
    getISOWeek,
} from "@/lib/utils/dates";
import { callGemini } from "@/lib/gemini/client";
import {
    buildSeasonalTipPrompt,
    buildDailySummaryPrompt,
    DailySummaryParams,
} from "@/lib/gemini/prompts";
import { parseGeminiJSON, DailySummaryResponse } from "@/lib/gemini/types";
import { fetchWeatherForecast, weatherEmoji, DayForecast } from "@/lib/weather/client";
import {
    TASK_BADGE_STYLES,
    TASK_TYPE_LABELS,
    SECTION_COLOR_STYLES,
} from "@/lib/constants/taskStyles";
import { CareTask, Plant, TaskType } from "@/lib/types";
import { TaskCard } from "@/components/tasks/TaskCard";
import { GroupedTaskRows } from "@/components/tasks/GroupedTaskRows";
import { SuggestionTaskRow } from "@/components/tasks/SuggestionTaskRow";
import { useExitingList } from "@/lib/hooks/useExitingList";
import { VacationSection } from "@/components/tasks/VacationSection";
import { PlantGroupCard } from "@/components/tasks/PlantGroupCard";
import { DailySummaryCard, BatchAction } from "@/components/tasks/DailySummaryCard";
import { WateringCanSelector, NO_CAN } from "@/components/tasks/WateringCanSelector";

type Tab = "idag" | "kommende";
type SortBy = "oppgave" | "plante" | "plass";

// How long the AI daily summary is trusted before refetching — deliberately
// decoupled from task completions (see tasksRef below) so checking off
// plants while watering never triggers a refetch/re-render on its own.
const SUMMARY_REFRESH_MINUTES = 30;

type TaskWithPlant = CareTask & {
    plant: Plant;
    locationName: string;
    zoneName: string;
    potName?: string;
};

export default function HjemPage() {
    const [activeTab, setActiveTab] = useState<Tab>("idag");
    const [sortBy, setSortBy] = useState<SortBy>("oppgave");
    const [showCompleted, setShowCompleted] = useState(false);
    const [canFertilizerId, setCanFertilizerId] = useState(NO_CAN);
    const [prefsLoaded, setPrefsLoaded] = useState(false);
    const [filterSheetOpen, setFilterSheetOpen] = useState(false);
    const [dailySummary, setDailySummary] = useState<DailySummaryResponse | null>(null);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [seasonalTip, setSeasonalTip] = useState<string | null>(null);
    const [weather, setWeather] = useState<DayForecast[] | null>(null);
    const [fertOpen, setFertOpen] = useState(false);
    const fertAutoOpened = useRef(false);

    const plants = usePlantsStore((s) => s.plants);
    const { tasks, completeTask, doNowTask, snoozeTask, uncompleteTask } = useTasksStore();
    const { locations, pots, fertilizers, settings } = useSettingsStore();

    // Mirrored into refs so the periodic daily-summary refresh below can
    // always read current data without depending on tasks/plants directly —
    // depending on them would re-run the whole effect (and refetch+re-render
    // the AI summary text) on every single task completion, which is exactly
    // what made checking off plants while watering feel sluggish.
    const tasksRef = useRef(tasks);
    useEffect(() => { tasksRef.current = tasks; }, [tasks]);
    const plantsRef = useRef(plants);
    useEffect(() => { plantsRef.current = plants; }, [plants]);
    const locationsRef = useRef(locations);
    useEffect(() => { locationsRef.current = locations; }, [locations]);

    const today = new Date();
    const todayISO = toISODate(today);
    const seasonKey = `seasonal-tip-${today.getFullYear()}-${getNorwegianSeason(today)
        .toLowerCase()
        .replace(/\s+/g, "-")}`;

    const weatherCacheKey = `weather-forecast-${settings.city}-${todayISO}`;

    useEffect(() => {
        const s = localStorage.getItem("home-sort-by") as SortBy | null;
        if (s) setSortBy(s);
        const c = localStorage.getItem("home-show-completed");
        if (c !== null) setShowCompleted(c === "true");
        // Session-scoped: what's in the can only makes sense for the current
        // watering round, not as a lasting preference across visits.
        const can = sessionStorage.getItem("home-can-fertilizer-id");
        if (can) setCanFertilizerId(can);
        setPrefsLoaded(true);
    }, []);

    // Gate persisting on prefsLoaded so this doesn't fire on the very first
    // render (before the load effect above has applied) and overwrite the
    // just-loaded value with the pre-load default — the write effect and the
    // read effect above both run on that same initial pass.
    useEffect(() => {
        if (!prefsLoaded) return;
        localStorage.setItem("home-sort-by", sortBy);
    }, [sortBy, prefsLoaded]);
    useEffect(() => {
        if (!prefsLoaded) return;
        localStorage.setItem("home-show-completed", String(showCompleted));
    }, [showCompleted, prefsLoaded]);
    useEffect(() => {
        if (!prefsLoaded) return;
        sessionStorage.setItem("home-can-fertilizer-id", canFertilizerId);
    }, [canFertilizerId, prefsLoaded]);

    useEffect(() => {
        const stale: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            if (key.startsWith("weather-forecast-") && key !== weatherCacheKey) stale.push(key);
            if (key.startsWith("seasonal-tip-") && key !== seasonKey) stale.push(key);
            if (key.startsWith("daily-ai-summary-v1-")) stale.push(key); // retired scheme, keyed on task count
            if (key.startsWith("daily-ai-summary-v2-") && key !== `daily-ai-summary-v2-${todayISO}`) stale.push(key);
        }
        stale.forEach((k) => localStorage.removeItem(k));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!settings.city) return;
        const cachedWeather = localStorage.getItem(weatherCacheKey);
        if (cachedWeather) {
            try {
                setWeather(JSON.parse(cachedWeather));
            } catch {
                /* ignore */
            }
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

        const outdoor = plants.filter(
            (p) => locations.find((l) => l.id === p.locationId)?.isOutdoor
        );
        const indoor = plants.filter(
            (p) => !locations.find((l) => l.id === p.locationId)?.isOutdoor
        );
        const summarize = (ps: Plant[]) => ps.map((p) => p.commonName ?? p.name).join(", ");
        const plantSummary = [
            outdoor.length ? `Ute: ${summarize(outdoor)}` : "",
            indoor.length ? `Inne: ${summarize(indoor)}` : "",
        ]
            .filter(Boolean)
            .join("\n");

        const cachedWeatherRaw = localStorage.getItem(weatherCacheKey);
        let weatherForecast: string | undefined;
        if (cachedWeatherRaw) {
            try {
                const days: DayForecast[] = JSON.parse(cachedWeatherRaw);
                const DAY_ABBR = ["sø", "ma", "ti", "on", "to", "fr", "lø"];
                weatherForecast = days
                    .map((d) => {
                        const abbr = DAY_ABBR[new Date(d.date).getDay()];
                        return `${abbr} ${weatherEmoji(d.weatherCode)} ${d.tempMax}°`;
                    })
                    .join(", ");
            } catch {
                /* ignore */
            }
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
                    t.type === "gjødsling" &&
                    t.dueDate <= todayISO &&
                    (!t.snoozedUntil || t.snoozedUntil <= todayISO)
            );
            if (hasUncompletedFertToday) {
                setFertOpen(true);
                fertAutoOpened.current = true;
            }
        }
    }, [tasks, todayISO]);

    useEffect(() => {
        if (!settings.geminiModel) return;

        function loadOrFetchSummary() {
            const currentTasks = tasksRef.current;
            const currentPlants = plantsRef.current;
            const currentLocations = locationsRef.current;
            if (!currentTasks.length || !currentPlants.length) return;

            const todayStr = toISODate(new Date());
            const summaryKey = `daily-ai-summary-v2-${todayStr}`;
            const cachedRaw = localStorage.getItem(summaryKey);
            if (cachedRaw) {
                try {
                    const parsed = JSON.parse(cachedRaw) as {
                        data: DailySummaryResponse;
                        fetchedAt: number;
                    };
                    setDailySummary(parsed.data);
                    const ageMinutes = (Date.now() - parsed.fetchedAt) / 60_000;
                    if (ageMinutes < SUMMARY_REFRESH_MINUTES) return;
                } catch {
                    /* fall through and refetch */
                }
            }

            const DAY_NAMES = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
            const locMap = new Map<
                string,
                {
                    name: string;
                    isOutdoor: boolean;
                    tasks: { plantName: string; type: string; daysOverdue: number }[];
                }
            >();
            for (const task of currentTasks) {
                if (task.completedAt) continue;
                if (task.snoozedUntil && task.snoozedUntil > todayStr) continue;
                if (task.dueDate > todayStr) continue;
                const plant = currentPlants.find((p) => p.id === task.plantId);
                if (!plant) continue;
                const location = currentLocations.find((l) => l.id === plant.locationId);
                if (!location) continue;
                if (!locMap.has(location.id)) {
                    locMap.set(location.id, {
                        name: location.name,
                        isOutdoor: location.isOutdoor,
                        tasks: [],
                    });
                }
                const daysOverdue =
                    task.dueDate < todayStr
                        ? Math.round(
                              (new Date(todayStr).getTime() - new Date(task.dueDate).getTime()) /
                                  86_400_000
                          )
                        : 0;
                locMap
                    .get(location.id)!
                    .tasks.push({
                        plantName: plant.commonName ?? plant.name,
                        type: task.type,
                        daysOverdue,
                    });
            }

            const upcomingByDay: DailySummaryParams["upcomingByDay"] = [];
            for (let i = 1; i <= 3; i++) {
                const date = toISODate(addDays(new Date(), i));
                const dayTasks: { plantName: string; type: string; locationName: string }[] = [];
                for (const task of currentTasks) {
                    if (task.completedAt) continue;
                    if (task.snoozedUntil && task.snoozedUntil > date) continue;
                    const effective =
                        task.snoozedUntil && task.snoozedUntil >= todayStr
                            ? task.snoozedUntil
                            : task.dueDate;
                    if (effective !== date) continue;
                    const plant = currentPlants.find((p) => p.id === task.plantId);
                    if (!plant) continue;
                    const location = currentLocations.find((l) => l.id === plant.locationId);
                    dayTasks.push({
                        plantName: plant.commonName ?? plant.name,
                        type: task.type,
                        locationName: location?.name ?? "",
                    });
                }
                if (dayTasks.length > 0) {
                    upcomingByDay.push({
                        date,
                        dayName: DAY_NAMES[new Date(date).getDay()],
                        tasks: dayTasks,
                    });
                }
            }

            const todayByLocation = [...locMap.values()];
            if (todayByLocation.length === 0 && upcomingByDay.length === 0) return;

            setSummaryLoading(true);
            const prompt = buildDailySummaryPrompt({
                today: todayStr,
                todayDayName: DAY_NAMES[new Date().getDay()],
                todayByLocation,
                upcomingByDay,
            });
            callGemini(prompt, settings.geminiModel)
                .then((text) => {
                    const data = parseGeminiJSON<DailySummaryResponse>(text);
                    localStorage.setItem(
                        summaryKey,
                        JSON.stringify({ data, fetchedAt: Date.now() })
                    );
                    setDailySummary(data);
                })
                .catch(() => {})
                .finally(() => setSummaryLoading(false));
        }

        loadOrFetchSummary();
        const interval = setInterval(loadOrFetchSummary, SUMMARY_REFRESH_MINUTES * 60_000);
        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [todayISO, settings.geminiModel]);

    function resolveTask(task: CareTask): TaskWithPlant | null {
        const plant = plants.find((p) => p.id === task.plantId);
        if (!plant) return null;
        const location = locations.find((l) => l.id === plant.locationId);
        const zone = location?.zones.find((z) => z.id === plant.zoneId);
        const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
        return {
            ...task,
            plant,
            locationName: location?.name ?? "",
            zoneName: zone?.name ?? "",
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
            return t.dueDate <= todayISO || (!!t.snoozedUntil && t.snoozedUntil <= todayISO);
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
    const todayTasks: TaskWithPlant[] = todayTasksRaw
        .filter((t) => {
            if (t.completedAt) return showCompleted;
            return oldestOpen.get(`${t.plantId}-${t.type}`)?.id === t.id;
        })
        .sort((a, b) => {
            const loc = a.locationName.localeCompare(b.locationName, "nb");
            if (loc !== 0) return loc;
            const zone = a.zoneName.localeCompare(b.zoneName, "nb");
            if (zone !== 0) return zone;
            return (a.potName ?? "").localeCompare(b.potName ?? "", "nb");
        });

    function isVacationWatering(t: TaskWithPlant): boolean {
        if (t.plant.potId) return pots.find((p) => p.id === t.plant.potId)?.onVacation ?? false;
        return t.plant.onVacation ?? false;
    }

    const allFertilizingTasks = todayTasks.filter((t) => t.type === "gjødsling");
    const allWateringTasks = todayTasks.filter((t) => t.type === "vanning");
    const vacationWatering = allWateringTasks.filter(isVacationWatering);
    const wateringTasks = allWateringTasks.filter((t) => !isVacationWatering(t));
    const otherTasks = todayTasks.filter((t) => t.type !== "gjødsling" && t.type !== "vanning");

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
        const fa = a[0],
            fb = b[0];
        const loc = fa.locationName.localeCompare(fb.locationName, "nb");
        if (loc !== 0) return loc;
        const zone = fa.zoneName.localeCompare(fb.zoneName, "nb");
        if (zone !== 0) return zone;
        return (fa.potName ?? "").localeCompare(fb.potName ?? "", "nb");
    });

    // Open + completed solo tasks are rendered together, sorted by
    // location/zone/pot, so a room keeps one place in the list regardless of
    // completion state instead of splitting into two separate blocks (which
    // repeats that room's header) when "vis fullførte oppgaver" is on.
    const soloFertilizingAll = [...soloFertilizing, ...completedFertilizing].sort((a, b) => {
        const loc = a.locationName.localeCompare(b.locationName, "nb");
        if (loc !== 0) return loc;
        const zone = a.zoneName.localeCompare(b.zoneName, "nb");
        if (zone !== 0) return zone;
        return (a.potName ?? "").localeCompare(b.potName ?? "", "nb");
    });
    const displayedSoloFertilizing = useExitingList(soloFertilizingAll);

    async function handleComplete(
        taskId: string,
        note?: string,
        fertilizerUsed?: string,
        date?: string,
        alsoWater?: boolean
    ) {
        const task = tasks.find((t) => t.id === taskId);
        if (!task) return;
        const plant = plants.find((p) => p.id === task.plantId);
        if (!plant) return;
        await completeTask(taskId, plant, note, fertilizerUsed, date);
        if (alsoWater) {
            await doNowTask(plant, "vanning", undefined, undefined, date);
        }
    }

    function handleSnooze(taskId: string, days: number, note?: string) {
        snoozeTask(taskId, days, note);
    }

    async function handleUncomplete(taskId: string) {
        await uncompleteTask(taskId);
    }

    async function handleBatchSnooze(action: BatchAction) {
        for (const id of action.taskIds) {
            await snoozeTask(id, action.daysFromToday);
        }
    }

    async function handleBatchToday(action: BatchAction) {
        for (const id of action.pullTaskIds ?? []) {
            await snoozeTask(id, 0);
        }
    }

    // Upcoming tasks: next 7 days (excluding today), not completed, not snoozed
    const upcomingDays: { date: string; label: string; tasks: TaskWithPlant[] }[] = [];
    for (let i = 1; i <= 7; i++) {
        const date = toISODate(addDays(today, i));
        const dayTasks = tasks
            .filter((t) => {
                if (t.completedAt) return false;
                if (t.snoozedUntil && t.snoozedUntil > date) return false;
                const effectiveDate =
                    t.snoozedUntil && t.snoozedUntil >= todayISO ? t.snoozedUntil : t.dueDate;
                return effectiveDate === date;
            })
            .map(resolveTask)
            .filter((t): t is TaskWithPlant => t !== null)
            .filter((t) => t.type !== "vanning" || !isVacationWatering(t));

        if (dayTasks.length > 0) {
            const dateObj = fromISODate(date);
            upcomingDays.push({
                date,
                label: formatDayLabel(dateObj, today),
                tasks: dayTasks,
            });
        }
    }

    const TASK_LABELS = TASK_TYPE_LABELS;

    // Batch action detection
    const batchActions: BatchAction[] = (() => {
        const BATCHABLE = new Set(["gjødsling", "ompotting", "hypping", "sprøyting", "beskjæring"]);
        const BATCH_LABELS: Record<string, string> = {
            gjødsling: "gjødsling",
            ompotting: "ompotting",
            hypping: "hypping",
            sprøyting: "bladdusj",
            beskjæring: "beskjæring",
        };
        const DAY_NAMES = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
        // Disambiguates the target day: a plain weekday name is ambiguous once the
        // gap reaches 7 days, since it then lands back on today's own weekday and
        // could be misread as "today" instead of "next [weekday]".
        function relativeDayLabel(daysFromToday: number, dayName: string): string {
            if (daysFromToday === 1) return "i morgen";
            if (daysFromToday >= 7) return `neste ${dayName}`;
            return dayName;
        }
        // Origin-day label for an item being moved — "i dag" / "i morgen" /
        // weekday it's currently sitting on, so the info list under each
        // batch button can show where each task is coming from.
        function originDayLabel(date: string): string {
            const daysFrom = Math.round(
                (new Date(date).getTime() - new Date(todayISO).getTime()) / 86_400_000
            );
            if (daysFrom === 0) return "i dag";
            if (daysFrom === 1) return "i morgen";
            const dayName = DAY_NAMES[new Date(date).getDay()];
            return daysFrom >= 7 ? `neste ${dayName}` : dayName;
        }

        const byType = new Map<string, { date: string; id: string; plantName: string }[]>();

        for (const t of todayTasksRaw) {
            if (t.completedAt || !BATCHABLE.has(t.type)) continue;
            if (!byType.has(t.type)) byType.set(t.type, []);
            byType.get(t.type)!.push({ date: todayISO, id: t.id, plantName: t.plant.commonName ?? t.plant.name });
        }
        for (const { date, tasks: dayTasks } of upcomingDays.slice(0, 3)) {
            for (const t of dayTasks) {
                if (!BATCHABLE.has(t.type)) continue;
                if (!byType.has(t.type)) byType.set(t.type, []);
                byType.get(t.type)!.push({ date, id: t.id, plantName: t.plant.commonName ?? t.plant.name });
            }
        }

        const actions: BatchAction[] = [];
        for (const [type, dayItems] of byType) {
            const uniqueDates = [...new Set(dayItems.map((i) => i.date))].sort();
            if (uniqueDates.length < 2) continue;
            const targetDate = uniqueDates.at(-1)!;
            const daysFromToday = Math.round(
                (new Date(targetDate).getTime() - new Date(todayISO).getTime()) / 86_400_000
            );
            const toSnooze = dayItems.filter((i) => i.date < targetDate);
            if (toSnooze.length === 0) continue;
            const dayName = DAY_NAMES[new Date(targetDate).getDay()];
            const alreadyAtTarget = dayItems.filter((i) => i.date === targetDate);
            const totalCount = toSnooze.length + alreadyAtTarget.length;
            actions.push({
                label: `Samle ${BATCH_LABELS[type]} til ${relativeDayLabel(daysFromToday, dayName)} (${totalCount} oppgaver)`,
                taskIds: toSnooze.map((i) => i.id),
                pullTaskIds: alreadyAtTarget.map((i) => i.id),
                daysFromToday,
                items: [...toSnooze, ...alreadyAtTarget]
                    .sort((a, b) => a.date.localeCompare(b.date) || a.plantName.localeCompare(b.plantName, "nb"))
                    .map((i) => ({ id: i.id, plantName: i.plantName, dayLabel: originDayLabel(i.date) })),
            });
        }
        return actions;
    })();

    // Grouping for plante view
    const plantGroupMap = new Map<string, TaskWithPlant[]>();
    for (const t of todayTasks) {
        if (!plantGroupMap.has(t.plantId)) plantGroupMap.set(t.plantId, []);
        plantGroupMap.get(t.plantId)!.push(t);
    }
    const plantGroups = [...plantGroupMap.entries()].sort(([, a], [, b]) => {
        const nameA = a[0].plant.commonName ?? a[0].plant.name;
        const nameB = b[0].plant.commonName ?? b[0].plant.name;
        return nameA.localeCompare(nameB, "nb");
    });

    // Grouping for plass view
    const plassGroupMap = new Map<string, TaskWithPlant[]>();
    for (const t of todayTasks) {
        const key = t.locationName || "Ukjent";
        if (!plassGroupMap.has(key)) plassGroupMap.set(key, []);
        plassGroupMap.get(key)!.push(t);
    }
    const plassGroups = [...plassGroupMap.entries()].sort(([a], [b]) => a.localeCompare(b, "nb"));

    const filterActive = sortBy !== "oppgave" || showCompleted;

    return (
        <>
            <PageHeader title="Hjem" />

            <div className="px-4 pt-4 pb-24">
                {/* Date + season + weather row + AI seasonal tip */}
                <div className="mb-4 text-center">
                    <p className="text-xs text-[#8FA882]">
                        {formatFullNorwegianDate(today)} · uke {getISOWeek(today)} ·{" "}
                        {getNorwegianSeason(today)}
                    </p>
                    {weather &&
                        weather.length > 0 &&
                        (() => {
                            const DAY_ABBR = ["sø", "ma", "ti", "on", "to", "fr", "lø"];
                            const DAY_FULL = [
                                "søndag",
                                "mandag",
                                "tirsdag",
                                "onsdag",
                                "torsdag",
                                "fredag",
                                "lørdag",
                            ];
                            return (
                                <div
                                    aria-label="Værvarsel"
                                    className="mt-2 flex justify-center gap-0">
                                    {weather.map((d) => (
                                        <div
                                            key={d.date}
                                            className="flex flex-col items-center w-9"
                                            title={`${DAY_FULL[new Date(d.date).getDay()]}, maks ${
                                                d.tempMax
                                            }°C`}>
                                            <span className="text-[10px] text-[#8FA882] leading-tight">
                                                {DAY_ABBR[new Date(d.date).getDay()]}
                                            </span>
                                            <span
                                                className="text-base leading-tight"
                                                aria-hidden="true">
                                                {weatherEmoji(d.weatherCode)}
                                            </span>
                                            <span className="text-[10px] text-[#8FA882] leading-tight">
                                                {d.tempMax}°
                                            </span>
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

                {/* Tab switcher + filter button */}
                <div className="flex items-center gap-2 mb-4">
                    <div role="tablist" className="flex gap-1 bg-[#E8F0E0] rounded-full p-1 flex-1">
                        {(["idag", "kommende"] as Tab[]).map((tab) => (
                            <button
                                key={tab}
                                role="tab"
                                aria-selected={activeTab === tab}
                                onClick={() => setActiveTab(tab)}
                                className={`flex-1 py-1.5 text-sm font-medium rounded-full transition-colors ${
                                    activeTab === tab
                                        ? "bg-[#2D5016] text-white"
                                        : "text-[#8FA882] hover:text-[#2D5016]"
                                }`}>
                                {tab === "idag" ? "I dag" : "Kommende"}
                            </button>
                        ))}
                    </div>
                    {activeTab === "idag" && (
                        <button
                            onClick={() => setFilterSheetOpen(true)}
                            aria-label="Sorter og filtrer"
                            className="relative w-9 h-9 flex items-center justify-center rounded-full bg-[#E8F0E0] text-[#2D5016] shrink-0">
                            <SlidersHorizontal size={17} />
                            {filterActive && (
                                <span className="absolute top-1 right-1 w-2 h-2 bg-[#7BAE4F] rounded-full" />
                            )}
                        </button>
                    )}
                </div>

                {activeTab === "idag" && (
                    <>
                        <DailySummaryCard
                            summary={dailySummary}
                            loading={summaryLoading}
                            sortBy={sortBy}
                            batchActions={batchActions}
                            onBatchSnooze={handleBatchSnooze}
                            onBatchToday={handleBatchToday}
                            mode="idag"
                        />
                        {todayTasks.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 gap-3">
                                <Leaf size={40} className="text-[#7BAE4F]" />
                                <p className="text-[#8FA882] text-center">
                                    Ingen gjøremål for i dag
                                </p>
                            </div>
                        ) : sortBy === "oppgave" ? (
                            <>
                                <TaskSection
                                    title="Vanning"
                                    icon={Droplets}
                                    color="blue"
                                    tasks={wateringTasks}
                                    fertilizers={fertilizers}
                                    snoozeDefaultDays={settings.snoozeDefaultDays}
                                    hideBadge
                                    onComplete={handleComplete}
                                    onSnooze={handleSnooze}
                                    onUncomplete={handleUncomplete}
                                />
                                {(sortedPotGroups.length > 0 ||
                                    soloFertilizing.length > 0 ||
                                    completedFertilizing.length > 0) && (
                                    <div
                                        className={`mb-4 rounded-xl border overflow-hidden ${SECTION_COLOR_STYLES.amber.border}`}>
                                        <button
                                            className={`flex items-center gap-2 w-full text-left px-3 py-2.5 ${SECTION_COLOR_STYLES.amber.header}`}
                                            aria-expanded={fertOpen}
                                            aria-controls="fert-section"
                                            onClick={() => setFertOpen((o) => !o)}>
                                            <Flower2
                                                size={14}
                                                aria-hidden="true"
                                                className={`shrink-0 ${SECTION_COLOR_STYLES.amber.text}`}
                                            />
                                            <h2
                                                className={`text-sm font-bold flex-1 ${SECTION_COLOR_STYLES.amber.text}`}>
                                                Gjødsling{" "}
                                                <span className="font-normal opacity-70">
                                                    ({completedFertilizing.length} av{" "}
                                                    {allFertilizingTasks.length})
                                                </span>
                                            </h2>
                                            {fertOpen ? (
                                                <ChevronUp
                                                    size={14}
                                                    aria-hidden="true"
                                                    className={SECTION_COLOR_STYLES.amber.text}
                                                />
                                            ) : (
                                                <ChevronDown
                                                    size={14}
                                                    aria-hidden="true"
                                                    className={SECTION_COLOR_STYLES.amber.text}
                                                />
                                            )}
                                        </button>
                                        {fertOpen && (
                                            <div
                                                id="fert-section"
                                                className="flex flex-col gap-2 p-2 bg-white">
                                                <WateringCanSelector
                                                    fertilizers={fertilizers}
                                                    value={canFertilizerId}
                                                    onChange={setCanFertilizerId}
                                                />
                                                {sortedPotGroups.map(([potId, groupTasks]) => (
                                                    <PotFertilizingGroup
                                                        key={potId}
                                                        tasks={groupTasks}
                                                        fertilizers={fertilizers}
                                                        snoozeDefaultDays={
                                                            settings.snoozeDefaultDays
                                                        }
                                                        onComplete={handleComplete}
                                                        onSnooze={handleSnooze}
                                                    />
                                                ))}
                                                <GroupedTaskRows
                                                    tasks={displayedSoloFertilizing}
                                                    fertilizers={fertilizers}
                                                    snoozeDefaultDays={settings.snoozeDefaultDays}
                                                    hideBadge
                                                    canFertilizerId={canFertilizerId === NO_CAN ? undefined : canFertilizerId}
                                                    onComplete={handleComplete}
                                                    onSnooze={handleSnooze}
                                                    onUncomplete={handleUncomplete}
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                                <TaskSection
                                    title="Annet"
                                    icon={Layers}
                                    color="neutral"
                                    subtitle="Forslag. Ikke tidskritiske gjøremål"
                                    tasks={otherTasks}
                                    fertilizers={fertilizers}
                                    snoozeDefaultDays={settings.snoozeDefaultDays}
                                    renderItem={(t) => (
                                        <SuggestionTaskRow
                                            task={t}
                                            plant={t.plant}
                                            potName={t.potName}
                                            exitPhase={t._exitPhase}
                                            fertilizers={fertilizers}
                                            onComplete={handleComplete}
                                            onUncomplete={handleUncomplete}
                                        />
                                    )}
                                    onComplete={handleComplete}
                                    onSnooze={handleSnooze}
                                    onUncomplete={handleUncomplete}
                                />
                                <VacationSection tasks={vacationWatering} />
                            </>
                        ) : sortBy === "plante" ? (
                            <div className="flex flex-col gap-2">
                                {plantGroups.map(([plantId, plantTasks]) => (
                                    <PlantGroupCard
                                        key={plantId}
                                        tasks={plantTasks}
                                        fertilizers={fertilizers}
                                        snoozeDefaultDays={settings.snoozeDefaultDays}
                                        onComplete={handleComplete}
                                        onSnooze={handleSnooze}
                                        onUncomplete={handleUncomplete}
                                    />
                                ))}
                            </div>
                        ) : (
                            <>
                                {plassGroups.map(([locationName, locationTasks]) => {
                                    const byPlant = new Map<string, typeof locationTasks>();
                                    for (const t of locationTasks) {
                                        if (!byPlant.has(t.plantId)) byPlant.set(t.plantId, []);
                                        byPlant.get(t.plantId)!.push(t);
                                    }
                                    const plantEntries = [...byPlant.entries()].sort(
                                        ([, a], [, b]) =>
                                            (
                                                a[0].plant.commonName ?? a[0].plant.name
                                            ).localeCompare(
                                                b[0].plant.commonName ?? b[0].plant.name,
                                                "nb"
                                            )
                                    );
                                    return (
                                        <TaskSection
                                            key={locationName}
                                            title={locationName}
                                            icon={MapPin}
                                            color="neutral"
                                            tasks={locationTasks}
                                            fertilizers={fertilizers}
                                            snoozeDefaultDays={settings.snoozeDefaultDays}
                                            subtitle={dailySummary?.byLocation?.[locationName]}
                                            onComplete={handleComplete}
                                            onSnooze={handleSnooze}
                                            onUncomplete={handleUncomplete}>
                                            {plantEntries.map(([plantId, plantTasks]) =>
                                                plantTasks.length > 1 ? (
                                                    <PlantGroupCard
                                                        key={plantId}
                                                        tasks={plantTasks}
                                                        fertilizers={fertilizers}
                                                        snoozeDefaultDays={
                                                            settings.snoozeDefaultDays
                                                        }
                                                        onComplete={handleComplete}
                                                        onSnooze={handleSnooze}
                                                        onUncomplete={handleUncomplete}
                                                    />
                                                ) : (
                                                    <TaskCard
                                                        key={plantTasks[0].id}
                                                        task={plantTasks[0]}
                                                        plant={plantTasks[0].plant}
                                                        locationName={plantTasks[0].locationName}
                                                        zoneName={plantTasks[0].zoneName}
                                                        potName={plantTasks[0].potName}
                                                        fertilizers={fertilizers}
                                                        snoozeDefaultDays={
                                                            settings.snoozeDefaultDays
                                                        }
                                                        onComplete={handleComplete}
                                                        onSnooze={handleSnooze}
                                                        onUncomplete={handleUncomplete}
                                                    />
                                                )
                                            )}
                                        </TaskSection>
                                    );
                                })}
                            </>
                        )}
                    </>
                )}

                {activeTab === "kommende" && (
                    <>
                        <DailySummaryCard
                            summary={dailySummary}
                            loading={summaryLoading}
                            mode="kommende"
                        />
                        {upcomingDays.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 gap-3">
                                <Leaf size={40} className="text-[#7BAE4F]" />
                                <p className="text-[#8FA882] text-center">
                                    Ingen kommende gjøremål de neste 7 dagene
                                </p>
                            </div>
                        ) : (
                            upcomingDays.map(({ date, label, tasks: dayTasks }) => (
                                <div key={date} className="mb-5">
                                    <h2 className="text-sm font-bold text-[#2D5016] mb-2 px-1">
                                        {label}
                                    </h2>
                                    <div className="flex flex-col gap-2">
                                        {dayTasks.map((t) => (
                                            <Link
                                                key={t.id}
                                                href={`/planter/${t.plant.id}`}
                                                className="flex items-center gap-3 bg-white rounded-xl border border-[#D4E0CC] px-3 py-2.5 hover:bg-[#E8F0E0] transition-colors">
                                                <div className="flex-shrink-0 w-8 h-8 rounded-full overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
                                                    {t.plant.photo ? (
                                                        <img
                                                            src={t.plant.photo}
                                                            alt={t.plant.name}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <Leaf
                                                            size={16}
                                                            className="text-[#7BAE4F]"
                                                        />
                                                    )}
                                                </div>
                                                <p className="flex-1 text-sm font-medium text-[#2D5016] truncate">
                                                    {t.plant.commonName ?? t.plant.name}
                                                </p>
                                                <span
                                                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                                        TASK_BADGE_STYLES[t.type]
                                                    }`}>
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
                aria-label="Legg til ny plante">
                <Plus size={24} />
            </Link>

            {/* Sort/filter bottom sheet */}
            {filterSheetOpen && (
                <>
                    <div
                        className="fixed inset-0 bg-black/40 z-[55]"
                        onClick={() => setFilterSheetOpen(false)}
                    />
                    <div className="fixed bottom-0 left-0 right-0 bg-white rounded-t-2xl z-[60] pb-20 md:bottom-auto md:top-1/2 md:left-1/2 md:right-auto md:-translate-x-1/2 md:-translate-y-1/2 md:w-full md:max-w-sm md:rounded-2xl md:pb-6">
                        <div className="p-6 pb-4">
                            <h2 className="text-base font-bold text-[#2D5016] mb-3">
                                Sorter etter
                            </h2>
                            <div className="flex flex-col gap-2 mb-5">
                                {[
                                    { value: "oppgave" as SortBy, label: "Oppgave", Icon: Layers },
                                    {
                                        value: "plante" as SortBy,
                                        label: "Plante",
                                        Icon: FlowerIcon,
                                    },
                                    { value: "plass" as SortBy, label: "Plass", Icon: MapPin },
                                ].map(({ value, label, Icon }) => (
                                    <button
                                        key={value}
                                        onClick={() => setSortBy(value)}
                                        className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors ${
                                            sortBy === value
                                                ? "border-[#2D5016] bg-[#E8F0E0]"
                                                : "border-[#D4E0CC] bg-white"
                                        }`}>
                                        <div
                                            className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                                sortBy === value
                                                    ? "bg-[#2D5016]/10"
                                                    : "bg-[#F0F4EC]"
                                            }`}>
                                            <Icon
                                                size={15}
                                                className={
                                                    sortBy === value
                                                        ? "text-[#2D5016]"
                                                        : "text-[#8FA882]"
                                                }
                                            />
                                        </div>
                                        <span className="flex-1 text-sm font-medium text-[#2D5016] text-left">
                                            {label}
                                        </span>
                                        <div
                                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                                sortBy === value
                                                    ? "border-[#2D5016] bg-[#2D5016]"
                                                    : "border-[#D4E0CC]"
                                            }`}>
                                            {sortBy === value && (
                                                <Check
                                                    size={11}
                                                    className="text-white"
                                                    strokeWidth={3}
                                                />
                                            )}
                                        </div>
                                    </button>
                                ))}
                            </div>

                            <h2 className="text-base font-bold text-[#2D5016] mb-3">Filter</h2>
                            <button
                                onClick={() => setShowCompleted((v) => !v)}
                                className="flex items-center gap-3 w-full px-4 py-3 rounded-xl border border-[#D4E0CC] bg-white">
                                <div className="w-8 h-8 rounded-full bg-[#F0F4EC] flex items-center justify-center">
                                    <Check size={15} className="text-[#8FA882]" />
                                </div>
                                <span className="flex-1 text-sm font-medium text-[#2D5016] text-left">
                                    Vis fullførte oppgaver
                                </span>
                                <div
                                    className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                                        showCompleted ? "bg-[#7BAE4F]" : "bg-[#D4E0CC]"
                                    }`}>
                                    <div
                                        className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                                            showCompleted ? "translate-x-5" : "translate-x-0.5"
                                        }`}
                                    />
                                </div>
                            </button>
                        </div>

                        <div className="px-6 pt-2">
                            <button
                                onClick={() => setFilterSheetOpen(false)}
                                className="w-full py-3 bg-[#2D5016] text-white rounded-full text-sm font-semibold">
                                Lukk
                            </button>
                        </div>
                    </div>
                </>
            )}
        </>
    );
}
