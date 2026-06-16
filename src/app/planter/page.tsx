'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Leaf, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { stageLabel } from '@/lib/utils/stages';

export default function PlanterPage() {
  const plants = usePlantsStore((s) => s.plants);
  const { locations } = useSettingsStore();
  const [search, setSearch] = useState('');
  const [filterLocationId, setFilterLocationId] = useState('alle');

  const filtered = plants.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.commonName ?? '').toLowerCase().includes(search.toLowerCase()) ||
      (p.latinName ?? '').toLowerCase().includes(search.toLowerCase());
    const matchesLocation =
      filterLocationId === 'alle' || p.locationId === filterLocationId;
    return matchesSearch && matchesLocation;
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

        {/* Location filter */}
        <Select value={filterLocationId} onValueChange={(v) => setFilterLocationId(v ?? '')}>
          <SelectTrigger className="w-full h-9">
            <SelectValue placeholder="Filtrer på lokasjon" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="alle">Alle lokasjoner</SelectItem>
            {locations.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Plant list */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Leaf size={40} className="text-[#7BAE4F]" />
            <p className="text-[#8FA882] text-center">
              {plants.length === 0
                ? 'Ingen planter ennå. Legg til din første plante!'
                : 'Ingen planter matcher søket.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {filtered.map((plant) => {
              const location = locations.find((l) => l.id === plant.locationId);
              const zone = location?.zones.find((z) => z.id === plant.zoneId);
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
                        {location.name} · {zone.name}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1 mt-1">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">
                        {stageLabel(plant.growthStage)}
                      </span>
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
