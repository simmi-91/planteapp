'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { Zone } from '@/lib/types';
import { useSettingsStore } from '@/lib/store/settingsStore';

interface ZoneComboboxProps {
  locationId: string;
  value: string;
  onChange: (zoneId: string) => void;
  onCreated?: (zone: Zone) => void;
}

export function ZoneCombobox({ locationId, value, onChange, onCreated }: ZoneComboboxProps) {
  const locations = useSettingsStore((s) => s.locations);
  const addZone = useSettingsStore((s) => s.addZone);
  const zones = locations.find((l) => l.id === locationId)?.zones ?? [];

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = zones.find((z) => z.id === value);

  const filtered = search.trim()
    ? zones.filter((z) => z.name.toLowerCase().includes(search.toLowerCase()))
    : zones;

  const exactMatch = zones.some((z) => z.name.toLowerCase() === search.trim().toLowerCase());

  function openDropdown() {
    setOpen(true);
    setSearch('');
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function close() {
    setOpen(false);
    setSearch('');
  }

  function select(zone: Zone) {
    onChange(zone.id);
    close();
  }

  async function createNew() {
    const name = search.trim();
    if (!name || creating || !locationId) return;
    setCreating(true);
    try {
      const before = new Set(
        (useSettingsStore.getState().locations.find((l) => l.id === locationId)?.zones ?? []).map((z) => z.id)
      );
      await addZone(locationId, {
        name,
        isRainExposed: false,
        lightCondition: 'halvskygge',
        hasGrowLight: false,
        hasHeatMat: false,
      });
      const created = (useSettingsStore.getState().locations.find((l) => l.id === locationId)?.zones ?? [])
        .find((z) => !before.has(z.id));
      if (created) {
        onChange(created.id);
        onCreated?.(created);
      }
    } finally {
      setCreating(false);
      close();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') close();
  }

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) close();
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      {open ? (
        <input
          ref={inputRef}
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Søk eller skriv nytt navn…"
          aria-label="Søk etter sone"
          aria-autocomplete="list"
          className="w-full h-10 px-3 pr-8 rounded-lg border border-[#7BAE4F] bg-white text-sm text-[#2D5016] outline-none ring-2 ring-[#7BAE4F]/20"
        />
      ) : (
        <button
          type="button"
          onClick={openDropdown}
          aria-haspopup="listbox"
          aria-expanded={false}
          aria-label="Velg sone"
          className="w-full h-10 px-3 pr-8 rounded-lg border border-[#D4E0CC] bg-white text-sm text-left hover:bg-[#F0F4EC] transition-colors"
        >
          {selected
            ? <span className="text-[#2D5016]">{selected.name}</span>
            : <span className="text-[#8FA882]">Velg sone…</span>
          }
        </button>
      )}
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8FA882] pointer-events-none"
      />

      {open && (
        <div role="listbox" aria-label="Soner" className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-[#D4E0CC] rounded-lg shadow-lg max-h-52 overflow-y-auto">
          {search.trim() && !exactMatch && (
            <button
              type="button"
              disabled={creating}
              onMouseDown={(e) => {
                e.preventDefault();
                createNew();
              }}
              className="w-full flex items-center gap-1.5 text-left px-3 py-2 text-sm text-[#2D5016] hover:bg-[#F0F4EC] border-b border-[#D4E0CC] font-medium disabled:opacity-50"
            >
              <Plus size={14} aria-hidden="true" />
              Legg til «{search.trim()}»
            </button>
          )}
          {filtered.length === 0 ? (
            <p className="px-3 py-2 text-xs text-[#8FA882]">Ingen treff</p>
          ) : (
            filtered.map((zone) => (
              <button
                key={zone.id}
                type="button"
                role="option"
                aria-selected={zone.id === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  select(zone);
                }}
                className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-[#F0F4EC] ${
                  zone.id === value
                    ? 'font-medium text-[#2D5016] bg-[#F0F4EC]'
                    : 'text-[#2D5016]'
                }`}
              >
                {zone.name}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
