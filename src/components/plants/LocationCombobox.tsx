'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { Location } from '@/lib/types';
import { useSettingsStore } from '@/lib/store/settingsStore';

interface LocationComboboxProps {
  value: string;
  onChange: (locationId: string) => void;
  onCreated?: (location: Location) => void;
}

export function LocationCombobox({ value, onChange, onCreated }: LocationComboboxProps) {
  const locations = useSettingsStore((s) => s.locations);
  const addLocation = useSettingsStore((s) => s.addLocation);

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = locations.find((l) => l.id === value);

  const filtered = search.trim()
    ? locations.filter((l) => l.name.toLowerCase().includes(search.toLowerCase()))
    : locations;

  const exactMatch = locations.some((l) => l.name.toLowerCase() === search.trim().toLowerCase());

  function openDropdown() {
    setOpen(true);
    setSearch('');
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function close() {
    setOpen(false);
    setSearch('');
  }

  function select(loc: Location) {
    onChange(loc.id);
    close();
  }

  async function createNew() {
    const name = search.trim();
    if (!name || creating) return;
    setCreating(true);
    try {
      const before = new Set(useSettingsStore.getState().locations.map((l) => l.id));
      await addLocation({ name, description: '', isOutdoor: false, zones: [] });
      const created = useSettingsStore.getState().locations.find((l) => !before.has(l.id));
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
          aria-label="Søk etter lokasjon"
          aria-autocomplete="list"
          className="w-full h-10 px-3 pr-8 rounded-lg border border-[#7BAE4F] bg-white text-sm text-[#2D5016] outline-none ring-2 ring-[#7BAE4F]/20"
        />
      ) : (
        <button
          type="button"
          onClick={openDropdown}
          aria-haspopup="listbox"
          aria-expanded={false}
          aria-label="Velg lokasjon"
          className="w-full h-10 px-3 pr-8 rounded-lg border border-[#D4E0CC] bg-white text-sm text-left hover:bg-[#F0F4EC] transition-colors"
        >
          {selected
            ? <span className="text-[#2D5016]">{selected.name}</span>
            : <span className="text-[#8FA882]">Velg lokasjon…</span>
          }
        </button>
      )}
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8FA882] pointer-events-none"
      />

      {open && (
        <div role="listbox" aria-label="Lokasjoner" className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-[#D4E0CC] rounded-lg shadow-lg max-h-52 overflow-y-auto">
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
            filtered.map((loc) => (
              <button
                key={loc.id}
                type="button"
                role="option"
                aria-selected={loc.id === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  select(loc);
                }}
                className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-[#F0F4EC] ${
                  loc.id === value
                    ? 'font-medium text-[#2D5016] bg-[#F0F4EC]'
                    : 'text-[#2D5016]'
                }`}
              >
                {loc.name}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
