'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Leaf, Sparkles, Archive, List, LayoutGrid, AlignJustify, Palmtree, Check, Loader2, Droplet } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { CheckInDialog } from '@/components/tasks/CheckInDialog';
import { TaskType, CareTask } from '@/lib/types';

type ViewMode = 'liste' | 'tiles' | 'mini';

const VIEW_KEY = 'plant-list-view';
const FILTER_KEY = 'plant-list-filter';
const SORT_KEY = 'plant-list-sort';
const SEARCH_KEY = 'plant-list-search';

const TASK_TYPE_LABELS: Record<TaskType, string> = {
  vanning: 'Vanning',
  gjødsling: 'Gjødsling',
  ompotting: 'Ompotting',
  hypping: 'Hypping',
  sprøyting: 'Sprøyting',
  beskjæring: 'Beskjæring',
};

export default function PlanterPage() {
  const plants = usePlantsStore((s) => s.plants);
  const { locations, pots, fertilizers } = useSettingsStore();
  const { tasks, completeTask, setTasks } = useTasksStore();

  const [search, setSearch] = useState('');
  const [filterBy, setFilterBy] = useState('alle');
  const [sortBy, setSortBy] = useState<'navn' | 'lokasjon' | 'nyest' | 'frekvens'>('navn');
  const [view, setView] = useState<ViewMode>('liste');

  // Selection / bulk mode
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTaskType, setBulkTaskType] = useState<TaskType>('vanning');
  const [bulkCheckInOpen, setBulkCheckInOpen] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    document.title = 'Planter · Planteapp';
    const savedView = localStorage.getItem(VIEW_KEY) as ViewMode | null;
    if (savedView && ['liste', 'tiles', 'mini'].includes(savedView)) setView(savedView);
    const savedFilter = sessionStorage.getItem(FILTER_KEY);
    if (savedFilter) setFilterBy(savedFilter);
    const savedSort = sessionStorage.getItem(SORT_KEY) as 'navn' | 'lokasjon' | 'nyest' | 'frekvens' | null;
    if (savedSort && ['navn', 'lokasjon', 'nyest', 'frekvens'].includes(savedSort)) setSortBy(savedSort);
    const savedSearch = sessionStorage.getItem(SEARCH_KEY);
    if (savedSearch) setSearch(savedSearch);
  }, []);

  function changeView(v: ViewMode) {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  }

  function changeFilter(v: string) {
    setFilterBy(v);
    sessionStorage.setItem(FILTER_KEY, v);
  }

  function changeSortBy(v: 'navn' | 'lokasjon' | 'nyest' | 'frekvens') {
    setSortBy(v);
    sessionStorage.setItem(SORT_KEY, v);
  }

  function changeSearch(v: string) {
    setSearch(v);
    sessionStorage.setItem(SEARCH_KEY, v);
  }

  function exitSelection() {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setBulkTaskType('vanning');
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((p) => p.id)));
    }
  }

  async function handleBulkComplete(note?: string, fertilizerUsed?: string, date?: string) {
    setBulkSaving(true);
    setBulkCheckInOpen(false);
    try {
      const selectedPlants = activePlants.filter((p) => selectedIds.has(p.id));
      const today = new Date().toISOString().slice(0, 10);

      // Phase 1: find or create a task for each plant
      const plantTaskPairs: { plant: (typeof plants)[number]; taskId: string }[] = [];
      const newlyCreated: CareTask[] = [];

      for (const plant of selectedPlants) {
        const existing = tasks.find(
          (t) => t.plantId === plant.id && t.type === bulkTaskType && !t.completedAt
        );
        if (existing) {
          plantTaskPairs.push({ plant, taskId: existing.id });
        } else {
          const res = await fetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ plantId: plant.id, type: bulkTaskType, dueDate: today }),
          });
          const newTask: CareTask = await res.json();
          newlyCreated.push(newTask);
          plantTaskPairs.push({ plant, taskId: newTask.id });
        }
      }

      // Phase 2: add newly created tasks to store so completeTask can find them
      if (newlyCreated.length > 0) {
        setTasks([...tasks, ...newlyCreated]);
      }

      // Phase 3: complete all tasks sequentially (avoids setTasks race conditions)
      for (const { plant, taskId } of plantTaskPairs) {
        await completeTask(taskId, plant, note, fertilizerUsed, date);
      }

      exitSelection();
    } finally {
      setBulkSaving(false);
    }
  }

  const activePlants = plants.filter((p) => !p.archivedAt);
  const archivedCount = plants.length - activePlants.length;

  const filtered = activePlants
    .filter((p) => {
      const matchesSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.commonName ?? '').toLowerCase().includes(search.toLowerCase()) ||
        (p.latinName ?? '').toLowerCase().includes(search.toLowerCase());
      const location = locations.find((l) => l.id === p.locationId);
      const matchesFilter =
        filterBy === 'alle' ||
        (filterBy === 'inne' && !location?.isOutdoor) ||
        (filterBy === 'ute' && location?.isOutdoor) ||
        (filterBy === 'ferie' && isOnVacation(p)) ||
        (filterBy === 'ingen-plan' && !p.geminiPlan) ||
        p.locationId === filterBy;
      return matchesSearch && matchesFilter;
    })
    .slice()
    .sort((a, b) => {
      if (sortBy === 'navn') {
        return (a.commonName ?? a.name).localeCompare(b.commonName ?? b.name, 'nb');
      }
      if (sortBy === 'nyest') {
        return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
      }
      if (sortBy === 'frekvens') {
        const freqA = a.geminiPlan ? 1 / a.geminiPlan.wateringIntervalDays : 0;
        const freqB = b.geminiPlan ? 1 / b.geminiPlan.wateringIntervalDays : 0;
        return freqA - freqB;
      }
      const locA = locations.find((l) => l.id === a.locationId);
      const locB = locations.find((l) => l.id === b.locationId);
      const zoneA = locA?.zones.find((z) => z.id === a.zoneId);
      const zoneB = locB?.zones.find((z) => z.id === b.zoneId);
      const potA = a.potId ? pots.find((p) => p.id === a.potId) : undefined;
      const potB = b.potId ? pots.find((p) => p.id === b.potId) : undefined;
      return (
        (locA?.name ?? '').localeCompare(locB?.name ?? '', 'nb') ||
        (zoneA?.name ?? '').localeCompare(zoneB?.name ?? '', 'nb') ||
        (potA?.name ?? '').localeCompare(potB?.name ?? '', 'nb') ||
        (a.commonName ?? a.name).localeCompare(b.commonName ?? b.name, 'nb')
      );
    });

  const typeLabel = (type: string) => type.charAt(0).toUpperCase() + type.slice(1);

  function isOnVacation(plant: (typeof plants)[number]): boolean {
    if (plant.potId) return pots.find((p) => p.id === plant.potId)?.onVacation ?? false;
    return plant.onVacation ?? false;
  }

  return (
    <>
      <PageHeader
        title="Planter"
        action={
          <button
            type="button"
            onClick={selectionMode ? exitSelection : () => setSelectionMode(true)}
            className="text-sm font-medium text-[#2D5016] hover:text-[#2D5016]/70 transition-colors"
            aria-pressed={selectionMode}
          >
            {selectionMode ? 'Ferdig' : 'Velg'}
          </button>
        }
      />

      <div className="px-4 py-4 pb-24 flex flex-col gap-3 max-w-lg mx-auto">
        {/* Search */}
        <Input
          aria-label="Søk etter plante"
          placeholder="Søk etter plante…"
          value={search}
          onChange={(e) => changeSearch(e.target.value)}
          className="h-10"
        />

        {/* Filters + view toggle */}
        <div className="flex gap-2 items-end">
          <div className="relative flex-1">
            <span className="absolute -top-2 left-2.5 z-10 px-1.5 text-[10px] font-medium text-[#8FA882] bg-[#F0F4EC] leading-none">
              Filter
            </span>
            <Select
              value={filterBy}
              onValueChange={(v) => changeFilter(v ?? 'alle')}
              items={{
                alle: 'Alle',
                inne: 'Inne',
                ute: 'Ute',
                ferie: 'Ferie vanning',
                'ingen-plan': 'Mangler pleieplan',
                ...Object.fromEntries(locations.map((l) => [l.id, l.name])),
              }}
            >
              <SelectTrigger className="w-full h-9" aria-label="Filter">
                <SelectValue placeholder="Alle" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="alle">Alle</SelectItem>
                <SelectItem value="inne">Inne</SelectItem>
                <SelectItem value="ute">Ute</SelectItem>
                <SelectSeparator />
                <SelectItem value="ferie">Ferie vanning</SelectItem>
                <SelectItem value="ingen-plan">Mangler pleieplan</SelectItem>
                {locations.length > 0 && <SelectSeparator />}
                {locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="relative">
            <span className="absolute -top-2 left-2.5 z-10 px-1.5 text-[10px] font-medium text-[#8FA882] bg-[#F0F4EC] leading-none">
              Sorter
            </span>
            <Select
              value={sortBy}
              onValueChange={(v) => changeSortBy(v as typeof sortBy)}
              items={{ lokasjon: 'Lokasjon', navn: 'Navn A–Å', nyest: 'Nyest først', frekvens: 'Sjelden → hyppig' }}
            >
              <SelectTrigger className="w-36 h-9" aria-label="Sorter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="lokasjon">Lokasjon</SelectItem>
                <SelectItem value="navn">Navn A–Å</SelectItem>
                <SelectItem value="nyest">Nyest først</SelectItem>
                <SelectItem value="frekvens">Sjelden → hyppig</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* View toggle */}
          <div role="group" aria-label="Visningstype" className="flex items-center rounded-lg border border-[#D4E0CC] overflow-hidden h-9">
            {([
              { key: 'liste', Icon: List, label: 'Listevisning' },
              { key: 'tiles', Icon: LayoutGrid, label: 'Flisevisning' },
              { key: 'mini', Icon: AlignJustify, label: 'Minilistevisning' },
            ] as { key: ViewMode; Icon: React.ElementType; label: string }[]).map(({ key, Icon, label }) => (
              <button
                key={key}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={view === key}
                onClick={() => changeView(key)}
                className={`flex items-center justify-center w-9 h-full transition-colors ${
                  view === key
                    ? 'bg-[#2D5016] text-white'
                    : 'text-[#8FA882] hover:bg-[#F0F4EC]'
                }`}
              >
                <Icon size={15} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        {/* Select all row – only in selection mode */}
        {selectionMode && (
          <div className="flex items-center justify-between py-1">
            <span className="text-xs text-[#8FA882]">{selectedIds.size} valgt</span>
            <button
              type="button"
              onClick={toggleSelectAll}
              className="text-sm font-medium text-[#2D5016] hover:text-[#2D5016]/70 transition-colors"
            >
              {selectedIds.size === filtered.length
                ? 'Fjern alle'
                : `Velg alle (${filtered.length})`}
            </button>
          </div>
        )}

        {/* Plant list */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Leaf size={40} aria-hidden="true" className="text-[#7BAE4F]" />
            <p className="text-[#8FA882] text-center">
              {activePlants.length === 0
                ? 'Ingen planter ennå. Legg til din første plante!'
                : 'Ingen planter matcher søket.'}
            </p>
          </div>
        ) : view === 'liste' ? (
          /* ── Stor liste ── */
          <div className="flex flex-col gap-2">
            {filtered.map((plant) => {
              const location = locations.find((l) => l.id === plant.locationId);
              const zone = location?.zones.find((z) => z.id === plant.zoneId);
              const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
              const isSelected = selectedIds.has(plant.id);
              return (
                <Link
                  key={plant.id}
                  href={`/planter/${plant.id}`}
                  onClick={(e) => {
                    if (selectionMode) {
                      e.preventDefault();
                      toggleSelect(plant.id);
                    }
                  }}
                  className={`flex items-center gap-3 bg-white rounded-xl border px-3 py-3 hover:bg-[#F0F4EC] transition-colors ${
                    selectionMode && isSelected
                      ? 'border-[#2D5016] ring-2 ring-[#2D5016]/20'
                      : 'border-[#D4E0CC]'
                  }`}
                >
                  {selectionMode && (
                    <div
                      className={`flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        isSelected
                          ? 'bg-[#2D5016] border-[#2D5016]'
                          : 'border-[#D4E0CC] bg-white'
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected && <Check size={11} className="text-white" />}
                    </div>
                  )}
                  <div className="flex-shrink-0 w-16 h-16 rounded-full overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
                    {plant.photo ? (
                      <img src={plant.photo} alt={plant.name} className="w-full h-full object-cover" />
                    ) : (
                      <Leaf size={26} className="text-[#7BAE4F]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-[#2D5016] truncate">
                      {plant.commonName ?? plant.name}
                      <span className="font-normal text-[#8FA882] ml-1.5">· {typeLabel(plant.type)}</span>
                    </p>
                    {location && zone && (
                      <p className="text-xs text-[#8FA882] truncate mt-0.5">
                        {location.name} · {zone.name}{pot ? ` · ${pot.name}` : ''}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1 mt-1">
                      {sortBy === 'frekvens' && (
                        <span
                          title={plant.geminiPlan ? `Vannes hver ${plant.geminiPlan.wateringIntervalDays}. dag` : 'Ingen pleieplan'}
                          aria-label={plant.geminiPlan ? `Vannes hver ${plant.geminiPlan.wateringIntervalDays}. dag` : 'Ingen pleieplan'}
                          className="flex items-center gap-0.5 text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-500 border border-blue-200 font-medium"
                        >
                          <Droplet size={10} aria-hidden="true" />
                          {plant.geminiPlan ? `${plant.geminiPlan.wateringIntervalDays}d` : '—'}
                        </span>
                      )}
                      {plant.status === 'dvale' && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">
                          I dvale
                        </span>
                      )}
                      {isOnVacation(plant) && (
                        <span className="flex items-center gap-0.5 text-xs px-2 py-0.5 rounded-full bg-teal-50 text-teal-600 border border-teal-200 font-medium">
                          <Palmtree size={10} /> Ferie
                        </span>
                      )}
                      {!plant.geminiPlan && (
                        <span className="flex items-center gap-0.5 text-xs px-2 py-0.5 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-medium">
                          <Sparkles size={10} /> Mangler pleieplan
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : view === 'tiles' ? (
          /* ── Tiles ── */
          <div className="grid grid-cols-2 gap-2">
            {filtered.map((plant) => {
              const location = locations.find((l) => l.id === plant.locationId);
              const isSelected = selectedIds.has(plant.id);
              return (
                <Link
                  key={plant.id}
                  href={`/planter/${plant.id}`}
                  onClick={(e) => {
                    if (selectionMode) {
                      e.preventDefault();
                      toggleSelect(plant.id);
                    }
                  }}
                  className={`relative flex flex-col bg-white rounded-xl border overflow-hidden hover:bg-[#F0F4EC] transition-colors ${
                    selectionMode && isSelected
                      ? 'border-[#2D5016] ring-2 ring-[#2D5016]/20'
                      : 'border-[#D4E0CC]'
                  }`}
                >
                  {selectionMode && (
                    <div
                      className={`absolute top-2 left-2 z-10 w-5 h-5 rounded-full border-2 flex items-center justify-center shadow-sm ${
                        isSelected
                          ? 'bg-[#2D5016] border-[#2D5016]'
                          : 'border-[#D4E0CC] bg-white'
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected && <Check size={11} className="text-white" />}
                    </div>
                  )}
                  <div className="w-full aspect-square bg-[#F0F4EC] flex items-center justify-center overflow-hidden">
                    {plant.photo ? (
                      <img src={plant.photo} alt={plant.name} className="w-full h-full object-cover" />
                    ) : (
                      <Leaf size={32} className="text-[#7BAE4F]" />
                    )}
                  </div>
                  <div className="px-2.5 py-2">
                    <p className="font-semibold text-sm text-[#2D5016] truncate">
                      {plant.commonName ?? plant.name}
                    </p>
                    <p className="text-xs text-[#8FA882] truncate">
                      {typeLabel(plant.type)}{location ? ` · ${location.name}` : ''}
                    </p>
                    {(sortBy === 'frekvens' || plant.status === 'dvale' || isOnVacation(plant) || !plant.geminiPlan) && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {sortBy === 'frekvens' && (
                          <span
                            title={plant.geminiPlan ? `Vannes hver ${plant.geminiPlan.wateringIntervalDays}. dag` : 'Ingen pleieplan'}
                            aria-label={plant.geminiPlan ? `Vannes hver ${plant.geminiPlan.wateringIntervalDays}. dag` : 'Ingen pleieplan'}
                            className="flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-500 border border-blue-200 font-medium"
                          >
                            <Droplet size={9} aria-hidden="true" />
                            {plant.geminiPlan ? `${plant.geminiPlan.wateringIntervalDays}d` : '—'}
                          </span>
                        )}
                        {plant.status === 'dvale' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">
                            Dvale
                          </span>
                        )}
                        {isOnVacation(plant) && (
                          <span className="flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-600 border border-teal-200 font-medium">
                            <Palmtree size={9} /> Ferie
                          </span>
                        )}
                        {!plant.geminiPlan && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-medium">
                            Ingen plan
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          /* ── Mini liste ── */
          <div className="bg-white rounded-xl border border-[#D4E0CC] overflow-hidden">
            {filtered.map((plant, i) => {
              const location = locations.find((l) => l.id === plant.locationId);
              const zone = location?.zones.find((z) => z.id === plant.zoneId);
              const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
              const isSelected = selectedIds.has(plant.id);
              return (
                <Link
                  key={plant.id}
                  href={`/planter/${plant.id}`}
                  onClick={(e) => {
                    if (selectionMode) {
                      e.preventDefault();
                      toggleSelect(plant.id);
                    }
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2 hover:bg-[#F0F4EC] transition-colors ${
                    i < filtered.length - 1 ? 'border-b border-[#D4E0CC]' : ''
                  } ${selectionMode && isSelected ? 'bg-[#F0F4EC]' : ''}`}
                >
                  {selectionMode && (
                    <div
                      className={`flex-shrink-0 w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        isSelected
                          ? 'bg-[#2D5016] border-[#2D5016]'
                          : 'border-[#D4E0CC] bg-white'
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected && <Check size={9} className="text-white" />}
                    </div>
                  )}
                  <div className="flex-shrink-0 w-8 h-8 rounded-lg overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
                    {plant.photo ? (
                      <img src={plant.photo} alt={plant.name} className="w-full h-full object-cover" />
                    ) : (
                      <Leaf size={14} className="text-[#7BAE4F]" />
                    )}
                  </div>
                  <p className="flex-1 min-w-0 text-sm font-medium text-[#2D5016] truncate">
                    {plant.commonName ?? plant.name}
                  </p>
                  {location && (
                    <span className="text-xs text-[#8FA882] shrink-0 hidden xs:inline truncate max-w-24">
                      {location.name}{zone ? ` · ${zone.name}` : ''}{pot ? ` · ${pot.name}` : ''}
                    </span>
                  )}
                  {sortBy === 'frekvens' && (
                    <span
                      title={plant.geminiPlan ? `Vannes hver ${plant.geminiPlan.wateringIntervalDays}. dag` : 'Ingen pleieplan'}
                      aria-label={plant.geminiPlan ? `Vannes hver ${plant.geminiPlan.wateringIntervalDays}. dag` : 'Ingen pleieplan'}
                      className="flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-500 border border-blue-200 font-medium shrink-0"
                    >
                      <Droplet size={9} aria-hidden="true" />
                      {plant.geminiPlan ? `${plant.geminiPlan.wateringIntervalDays}d` : '—'}
                    </span>
                  )}
                  {plant.status === 'dvale' && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium shrink-0">
                      Dvale
                    </span>
                  )}
                  {isOnVacation(plant) && (
                    <span title="Ferie vanning" aria-label="Ferie vanning" className="shrink-0 flex items-center">
                      <Palmtree size={12} aria-hidden="true" className="text-teal-500" />
                    </span>
                  )}
                  {!plant.geminiPlan && (
                    <span title="Mangler pleieplan" aria-label="Mangler pleieplan" className="shrink-0 flex items-center">
                      <Sparkles size={12} aria-hidden="true" className="text-slate-400" />
                    </span>
                  )}
                  <span className="text-xs text-[#8FA882] shrink-0">{typeLabel(plant.type)}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Archive link */}
      {archivedCount > 0 && (
        <div className="px-4 pb-6 max-w-lg mx-auto">
          <Link
            href="/planter/arkiv"
            className="flex items-center gap-2 text-sm text-[#8FA882] hover:text-[#2D5016] transition-colors"
          >
            <Archive size={14} aria-hidden="true" />
            {archivedCount} arkivert{archivedCount !== 1 ? 'e' : ''} plante{archivedCount !== 1 ? 'r' : ''} →
          </Link>
        </div>
      )}

      {/* FAB – hidden in selection mode */}
      {!selectionMode && (
        <Link
          href="/planter/ny"
          className="fixed bottom-20 right-4 w-14 h-14 bg-[#2D5016] text-white rounded-full flex items-center justify-center shadow-lg hover:bg-[#2D5016]/80 transition-colors z-40"
          aria-label="Legg til ny plante"
        >
          <Plus size={24} aria-hidden="true" />
        </Link>
      )}

      {/* Bulk action bar – sits above BottomNav */}
      {selectionMode && (
        <div className="fixed bottom-16 left-0 right-0 z-50 bg-white border-t border-[#D4E0CC] px-4 py-3 shadow-lg">
          <div className="flex gap-2 items-center max-w-lg mx-auto">
            <div className="relative flex-1">
              <span className="absolute -top-2 left-2.5 z-10 px-1.5 text-[10px] font-medium text-[#8FA882] bg-white leading-none">
                Oppgave
              </span>
              <Select
                value={bulkTaskType}
                onValueChange={(v) => setBulkTaskType(v as TaskType)}
                items={TASK_TYPE_LABELS}
              >
                <SelectTrigger className="h-9" aria-label="Velg oppgavetype">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(TASK_TYPE_LABELS) as [TaskType, string][]).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              disabled={selectedIds.size === 0 || bulkSaving}
              onClick={() => setBulkCheckInOpen(true)}
              className="shrink-0 bg-[#2D5016] text-white hover:bg-[#2D5016]/90 disabled:opacity-50"
              aria-label={`Utfør for ${selectedIds.size} planter`}
            >
              {bulkSaving ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                `Utfør for ${selectedIds.size}`
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Bulk check-in dialog */}
      <CheckInDialog
        open={bulkCheckInOpen}
        onClose={() => setBulkCheckInOpen(false)}
        taskType={bulkTaskType}
        fertilizers={bulkTaskType === 'gjødsling' ? fertilizers : undefined}
        onConfirm={handleBulkComplete}
      />
    </>
  );
}
