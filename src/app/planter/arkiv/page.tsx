'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronUp, RotateCcw, ArrowUp } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { formatLifecycleDate } from '@/lib/utils/dates';
import { LIFECYCLE_EVENT_LABELS } from '@/lib/types';

export default function ArkivPage() {
  const router = useRouter();
  const { plants, restorePlant } = usePlantsStore();
  const { locations, pots } = useSettingsStore();
  const generateTasksForPlant = useTasksStore((s) => s.generateTasksForPlant);

  const [search, setSearch] = useState('');
  const [filterYear, setFilterYear] = useState('alle');
  const [filterLocation, setFilterLocation] = useState('alle');
  const [sortBy, setSortBy] = useState<'nyest' | 'eldst' | 'navn'>('nyest');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const archived = plants.filter((p) => !!p.archivedAt);

  const years = [...new Set(archived.map((p) => p.archivedAt!.slice(0, 4)))].sort().reverse();

  useEffect(() => {
    function onScroll() {
      setShowScrollTop(window.scrollY > 300);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const filtered = archived
    .filter((p) => {
      const term = search.trim().toLowerCase();
      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        (p.commonName ?? '').toLowerCase().includes(term) ||
        (p.latinName ?? '').toLowerCase().includes(term);
      const matchesYear =
        filterYear === 'alle' || p.archivedAt!.startsWith(filterYear);
      const loc = locations.find((l) => l.id === p.locationId);
      const matchesLocation =
        filterLocation === 'alle' ||
        (filterLocation === 'inne' && !loc?.isOutdoor) ||
        (filterLocation === 'ute' && loc?.isOutdoor) ||
        p.locationId === filterLocation;
      return matchesSearch && matchesYear && matchesLocation;
    })
    .slice()
    .sort((a, b) => {
      if (sortBy === 'navn') return (a.commonName ?? a.name).localeCompare(b.commonName ?? b.name, 'nb');
      if (sortBy === 'eldst') return (a.archivedAt ?? '').localeCompare(b.archivedAt ?? '');
      return (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '');
    });

  async function handleRestore(id: string) {
    setRestoringId(id);
    try {
      await restorePlant(id);
      const plant = plants.find((p) => p.id === id);
      if (plant) await generateTasksForPlant({ ...plant, archivedAt: undefined });
      router.replace('/planter');
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <>
      <PageHeader title="Arkiv" backHref="/planter" />

      <div className="px-4 py-4 pb-24 max-w-lg mx-auto flex flex-col gap-3">
        {/* Search */}
        <Input
          aria-label="Søk i arkiv"
          placeholder="Søk i arkiv…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-10"
        />

        {/* Filters row */}
        <div className="flex gap-2">
          <Select
            value={filterYear}
            onValueChange={(v) => setFilterYear(v ?? 'alle')}
            items={{ alle: 'Alle år', ...Object.fromEntries(years.map((y) => [y, y])) }}
          >
            <SelectTrigger className="flex-1 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="alle">Alle år</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={y}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filterLocation}
            onValueChange={(v) => setFilterLocation(v ?? 'alle')}
            items={{ alle: 'Alle steder', inne: 'Inne', ute: 'Ute', ...Object.fromEntries(locations.map((l) => [l.id, l.name])) }}
          >
            <SelectTrigger className="flex-1 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="alle">Alle steder</SelectItem>
              <SelectItem value="inne">Inne</SelectItem>
              <SelectItem value="ute">Ute</SelectItem>
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={sortBy}
            onValueChange={(v) => setSortBy((v ?? 'nyest') as typeof sortBy)}
            items={{ nyest: 'Nyest', eldst: 'Eldst', navn: 'Navn' }}
          >
            <SelectTrigger className="flex-1 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nyest">Nyest arkivert</SelectItem>
              <SelectItem value="eldst">Eldst arkivert</SelectItem>
              <SelectItem value="navn">Navn A–Å</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Result count */}
        {filtered.length === 0 ? (
          <p className="text-sm text-[#8FA882] text-center py-8">
            {archived.length === 0 ? 'Ingen arkiverte planter ennå.' : 'Ingen treff.'}
          </p>
        ) : (
          <p className="text-xs text-[#8FA882]">{filtered.length} plante{filtered.length !== 1 ? 'r' : ''}</p>
        )}

        {/* Table */}
        {filtered.length > 0 && (
          <div className="border border-[#D4E0CC] rounded-xl overflow-hidden">
            {filtered.map((plant, idx) => {
              const isExpanded = expandedId === plant.id;
              const loc = locations.find((l) => l.id === plant.locationId);
              const zone = loc?.zones.find((z) => z.id === plant.zoneId);
              const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
              const sortedHistory = [...(plant.lifecycleHistory ?? [])].sort((a, b) =>
                a.date.localeCompare(b.date)
              );

              return (
                <div
                  key={plant.id}
                  className={idx > 0 ? 'border-t border-[#D4E0CC]' : ''}
                >
                  {/* Compact row */}
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : plant.id)}
                    aria-expanded={isExpanded}
                    aria-controls={`arkiv-detalj-${plant.id}`}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-[#F0F4EC] transition-colors active:bg-[#E8F0E0]"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-medium text-[#2D5016] truncate">
                        {plant.commonName ?? plant.name}
                      </span>
                      <span className="text-xs text-[#8FA882]">
                        {plant.status === 'dvale' ? 'I dvale' : 'Aktiv'} · {plant.archivedAt?.slice(0, 10)}
                      </span>
                    </div>
                    {isExpanded
                      ? <ChevronUp size={16} aria-hidden="true" className="shrink-0 text-[#8FA882] ml-2" />
                      : <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-[#8FA882] ml-2" />
                    }
                  </button>

                  {/* Expanded details */}
                  {isExpanded && (
                    <div id={`arkiv-detalj-${plant.id}`} className="px-3 pb-4 flex flex-col gap-3 border-t border-[#D4E0CC] bg-[#FAFCF8]">
                      {/* Meta */}
                      <div className="flex flex-wrap gap-x-4 gap-y-1 pt-3">
                        {plant.latinName && (
                          <span className="text-xs italic text-[#8FA882]">{plant.latinName}</span>
                        )}
                        {pot && (
                          <span className="text-xs text-[#8FA882]">Potte: {pot.name} ({pot.sizeLiters}L)</span>
                        )}
                        {loc && (
                          <span className="text-xs text-[#8FA882]">
                            {loc.name}{zone ? ` → ${zone.name}` : ''}
                          </span>
                        )}
                        <span className="text-xs text-[#8FA882]">
                          {plant.type.charAt(0).toUpperCase() + plant.type.slice(1)}
                        </span>
                      </div>

                      {/* Lifecycle history */}
                      {sortedHistory.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-[#2D5016] uppercase tracking-wide mb-1.5">Historikk</p>
                          <ul className="flex flex-col gap-1">
                            {sortedHistory.map((event, i) => (
                              <li key={i} className="flex items-baseline gap-2 text-xs">
                                <span className="text-[#8FA882] shrink-0 w-24">
                                  {formatLifecycleDate(event.date, event.datePrecision)}
                                </span>
                                <span className="text-[#2D5016]">
                                  {LIFECYCLE_EVENT_LABELS[event.type]}
                                  {event.notes ? ` — ${event.notes}` : ''}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Notes */}
                      {plant.notes && (
                        <div>
                          <p className="text-xs font-semibold text-[#2D5016] uppercase tracking-wide mb-1">Notater</p>
                          <p className="text-xs text-[#8FA882]">{plant.notes}</p>
                        </div>
                      )}

                      {/* Restore */}
                      <Button
                        variant="outline"
                        className="h-9 text-sm self-start gap-1.5"
                        onClick={() => handleRestore(plant.id)}
                        disabled={restoringId === plant.id}
                      >
                        <RotateCcw size={13} />
                        {restoringId === plant.id ? 'Gjenoppretter…' : 'Gjenopprett plante'}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Scroll to top */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-24 right-4 w-10 h-10 bg-white border border-[#D4E0CC] rounded-full flex items-center justify-center shadow-md hover:bg-[#F0F4EC] transition-colors z-40"
          aria-label="Scroll til toppen"
        >
          <ArrowUp size={16} className="text-[#2D5016]" />
        </button>
      )}
    </>
  );
}
