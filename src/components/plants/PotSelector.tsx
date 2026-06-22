'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { Pot, Zone } from '@/lib/types';

interface PotSelectorProps {
  locationId: string;
  zones: Zone[];
  value?: string;
  inGround?: boolean;
  onChange: (potId: string | undefined, zoneId: string | undefined, inGround: boolean) => void;
  pots: Pot[];
}

const IN_GROUND_ID = '__i-bakken__';

export function PotSelector({ locationId, zones, value, inGround, onChange, pots }: PotSelectorProps) {
  const filteredPots = pots.filter((p) => p.locationId === locationId);
  const selectedPot = filteredPots.find((p) => p.id === value);

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function getZoneName(zoneId: string) {
    return zones.find((z) => z.id === zoneId)?.name ?? zoneId;
  }

  type Option = { id: string; label: string; zoneId?: string };

  const options: Option[] = [
    { id: '', label: 'Uspesifisert potte' },
    { id: IN_GROUND_ID, label: 'I bakken' },
    ...filteredPots.map((p) => ({
      id: p.id,
      label: `${p.name} (${p.sizeLiters}L · ${getZoneName(p.zoneId)})`,
      zoneId: p.zoneId,
    })),
  ];

  const visibleOptions = search
    ? options.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()))
    : options;

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  function openDropdown() {
    setOpen(true);
    setSearch('');
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function select(opt: Option) {
    if (opt.id === IN_GROUND_ID) {
      onChange(undefined, undefined, true);
    } else {
      onChange(opt.id || undefined, opt.zoneId, false);
    }
    setOpen(false);
    setSearch('');
  }

  if (filteredPots.length === 0) {
    return (
      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-[#2D5016]">Potte</label>
        <p className="text-xs text-[#8FA882]">Ingen potter registrert for denne lokasjonen.</p>
      </div>
    );
  }

  const currentId = selectedPot ? selectedPot.id : inGround ? IN_GROUND_ID : '';
  const displayLabel = selectedPot
    ? `${selectedPot.name} (${selectedPot.sizeLiters}L · ${getZoneName(selectedPot.zoneId)})`
    : inGround
    ? 'I bakken'
    : null;

  return (
    <div className="flex flex-col gap-1.5" ref={containerRef}>
      <label className="text-sm font-medium text-[#2D5016]">Potte</label>
      <div className="relative">
        {open ? (
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Søk etter potte…"
            className="w-full h-10 px-3 pr-8 rounded-lg border border-[#7BAE4F] bg-white text-sm text-[#2D5016] outline-none ring-2 ring-[#7BAE4F]/20"
          />
        ) : (
          <button
            type="button"
            onClick={openDropdown}
            className="w-full h-10 px-3 pr-8 rounded-lg border border-[#D4E0CC] bg-white text-sm text-left hover:bg-[#F0F4EC] transition-colors"
          >
            {displayLabel
              ? <span className="text-[#2D5016]">{displayLabel}</span>
              : <span className="text-[#8FA882]">Uspesifisert potte</span>
            }
          </button>
        )}
        <ChevronDown
          size={16}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8FA882] pointer-events-none"
        />

        {open && (
          <div className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-[#D4E0CC] rounded-lg shadow-lg max-h-52 overflow-y-auto">
            {visibleOptions.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#8FA882]">Ingen treff</p>
            ) : (
              visibleOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => select(opt)}
                  className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-[#F0F4EC] ${
                    opt.id === currentId
                      ? 'font-medium text-[#2D5016] bg-[#F0F4EC]'
                      : opt.id === '' || opt.id === IN_GROUND_ID
                      ? 'text-[#8FA882]'
                      : 'text-[#2D5016]'
                  }`}
                >
                  {opt.label}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
