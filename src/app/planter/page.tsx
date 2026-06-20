'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Leaf, Sparkles, Archive } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input } from '@/components/ui/input';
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

export default function PlanterPage() {
  const plants = usePlantsStore((s) => s.plants);
  const { locations, pots } = useSettingsStore();
  const [search, setSearch] = useState('');
  const [filterLocationId, setFilterLocationId] = useState('alle');
  const [sortBy, setSortBy] = useState<'navn' | 'lokasjon' | 'nyest'>('lokasjon');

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
      const matchesLocation =
        filterLocationId === 'alle' ||
        (filterLocationId === 'inne' && !location?.isOutdoor) ||
        (filterLocationId === 'ute' && location?.isOutdoor) ||
        p.locationId === filterLocationId;
      return matchesSearch && matchesLocation;
    })
    .slice()
    .sort((a, b) => {
      if (sortBy === 'navn') {
        return (a.commonName ?? a.name).localeCompare(b.commonName ?? b.name, 'nb');
      }
      if (sortBy === 'nyest') {
        return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
      }
      // lokasjon: location → zone → pot → name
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

  return (
    <>
      <PageHeader title="Planter" />

      <div className="px-4 py-4 pb-24 flex flex-col gap-3 max-w-lg mx-auto">
        {/* Search */}
        <Input
          placeholder="Søk etter plante…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-10"
        />

        {/* Location filter + sort */}
        <div className="flex gap-2">
          <Select
            value={filterLocationId}
            onValueChange={(v) => setFilterLocationId(v ?? '')}
            items={{
              alle: 'Alle lokasjoner',
              inne: 'Inne',
              ute: 'Ute',
              ...Object.fromEntries(locations.map((l) => [l.id, l.name])),
            }}
          >
            <SelectTrigger className="flex-1 h-9">
              <SelectValue placeholder="Filtrer på lokasjon" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="alle">Alle lokasjoner</SelectItem>
              <SelectItem value="inne">Inne</SelectItem>
              <SelectItem value="ute">Ute</SelectItem>
              {locations.length > 0 && <SelectSeparator />}
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={sortBy}
            onValueChange={(v) => setSortBy(v as typeof sortBy)}
            items={{ lokasjon: 'Lokasjon', navn: 'Navn A–Å', nyest: 'Nyest først' }}
          >
            <SelectTrigger className="w-36 h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="lokasjon">Lokasjon</SelectItem>
              <SelectItem value="navn">Navn A–Å</SelectItem>
              <SelectItem value="nyest">Nyest først</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Plant list */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Leaf size={40} className="text-[#7BAE4F]" />
            <p className="text-[#8FA882] text-center">
              {activePlants.length === 0
                ? 'Ingen planter ennå. Legg til din første plante!'
                : 'Ingen planter matcher søket.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {filtered.map((plant) => {
              const location = locations.find((l) => l.id === plant.locationId);
              const zone = location?.zones.find((z) => z.id === plant.zoneId);
              const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
              return (
                <Link
                  key={plant.id}
                  href={`/planter/${plant.id}`}
                  className="flex items-center gap-3 bg-white rounded-xl border border-[#D4E0CC] px-3 py-3 hover:bg-[#F0F4EC] transition-colors"
                >
                  {/* Photo */}
                  <div className="flex-shrink-0 w-16 h-16 rounded-full overflow-hidden bg-[#F0F4EC] flex items-center justify-center">
                    {plant.photo ? (
                      <img
                        src={plant.photo}
                        alt={plant.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Leaf size={26} className="text-[#7BAE4F]" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-[#2D5016] truncate">
                      {plant.commonName ?? plant.name}
                    </p>
                    {location && zone && (
                      <p className="text-xs text-[#8FA882] truncate">
                        {location.name} · {zone.name}{pot ? ` · ${pot.name}` : ''}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1 mt-1">
                      {plant.status === 'dvale' && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">
                          I dvale
                        </span>
                      )}
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[#F0F4EC] text-[#8FA882] font-medium border border-[#D4E0CC]">
                        {plant.type.charAt(0).toUpperCase() + plant.type.slice(1)}
                      </span>
                      {!plant.geminiPlan && (
                        <span className="flex items-center gap-0.5 text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-500 border border-amber-200 font-medium">
                          <Sparkles size={10} />
                          Mangler pleieplan
                        </span>
                      )}
                    </div>
                  </div>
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
            <Archive size={14} />
            {archivedCount} arkivert{archivedCount !== 1 ? 'e' : ''} plante{archivedCount !== 1 ? 'r' : ''} →
          </Link>
        </div>
      )}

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
