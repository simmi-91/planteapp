'use client';

import { Pot, Zone } from '@/lib/types';

interface PotSelectorProps {
  locationId: string;
  zones: Zone[];
  value?: string;
  onChange: (potId: string | undefined, zoneId: string | undefined) => void;
  pots: Pot[];
}

export function PotSelector({ locationId, zones, value, onChange, pots }: PotSelectorProps) {
  const filteredPots = pots.filter((p) => p.locationId === locationId);

  function getZoneName(zoneId: string) {
    return zones.find((z) => z.id === zoneId)?.name ?? zoneId;
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium text-[#2D5016]">Velg potte (valgfritt)</label>
      <div className="flex flex-col gap-1.5">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name="pot-selector"
            checked={!value}
            onChange={() => onChange(undefined, undefined)}
            className="accent-[#2D5016]"
          />
          <span className="text-sm text-[#8FA882]">Ingen potte / i jord</span>
        </label>
        {filteredPots.map((pot) => (
          <label key={pot.id} className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="pot-selector"
              checked={value === pot.id}
              onChange={() => onChange(pot.id, pot.zoneId)}
              className="accent-[#2D5016]"
            />
            <span className="text-sm text-[#2D5016]">
              {pot.name} <span className="text-[#8FA882]">({pot.sizeLiters}L · {getZoneName(pot.zoneId)})</span>
            </span>
          </label>
        ))}
        {filteredPots.length === 0 && (
          <p className="text-xs text-[#8FA882]">Ingen potter registrert for denne lokasjonen.</p>
        )}
      </div>
    </div>
  );
}
