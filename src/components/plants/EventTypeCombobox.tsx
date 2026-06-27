'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { LIFECYCLE_EVENT_LABELS } from '@/lib/types';
import { usePlantsStore } from '@/lib/store/plantsStore';

interface EventTypeComboboxProps {
  value: string;
  onChange: (value: string) => void;
}

const PREDEFINED = Object.entries(LIFECYCLE_EVENT_LABELS).map(([key, label]) => ({
  value: key,
  label,
}));

export function EventTypeCombobox({ value, onChange }: EventTypeComboboxProps) {
  const plants = usePlantsStore((s) => s.plants);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const customTypes = [
    ...new Set(
      plants
        .flatMap((p) => (p.lifecycleHistory ?? []).map((e) => e.type))
        .filter((t) => !(t in LIFECYCLE_EVENT_LABELS))
    ),
  ];

  const allOptions = [
    ...PREDEFINED,
    ...customTypes.map((t) => ({ value: t, label: t })),
  ];

  const filtered = search.trim()
    ? allOptions.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()))
    : allOptions;

  const displayLabel = LIFECYCLE_EVENT_LABELS[value] ?? value;

  function openDropdown() {
    setOpen(true);
    setSearch('');
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function commitSearch() {
    const trimmed = search.trim();
    if (!trimmed) return;
    const match = allOptions.find(
      (o) => o.label.toLowerCase() === trimmed.toLowerCase()
    );
    onChange(match ? match.value : trimmed);
  }

  function select(opt: { value: string; label: string }) {
    onChange(opt.value);
    setOpen(false);
    setSearch('');
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      commitSearch();
      setOpen(false);
      setSearch('');
    } else if (e.key === 'Escape') {
      setOpen(false);
      setSearch('');
    }
  }

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        commitSearch();
        setOpen(false);
        setSearch('');
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <div ref={containerRef} className="relative">
      {open ? (
        <input
          ref={inputRef}
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Skriv eller velg hendelse…"
          aria-label="Søk etter hendelsestype"
          aria-autocomplete="list"
          className="w-full h-9 px-3 pr-8 rounded-lg border border-[#7BAE4F] bg-white text-sm text-[#2D5016] outline-none ring-2 ring-[#7BAE4F]/20"
        />
      ) : (
        <button
          type="button"
          onClick={openDropdown}
          aria-haspopup="listbox"
          aria-expanded={false}
          aria-label="Velg hendelsestype"
          className="w-full h-9 px-3 pr-8 rounded-lg border border-[#D4E0CC] bg-white text-sm text-left hover:bg-[#F0F4EC] transition-colors text-[#2D5016]"
        >
          {displayLabel || <span className="text-[#8FA882]">Velg hendelse…</span>}
        </button>
      )}
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8FA882] pointer-events-none"
      />

      {open && (
        <div role="listbox" aria-label="Hendelsestyper" className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-[#D4E0CC] rounded-lg shadow-lg max-h-52 overflow-y-auto">
          {search.trim() &&
            !allOptions.some(
              (o) => o.label.toLowerCase() === search.trim().toLowerCase()
            ) && (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(search.trim());
                  setOpen(false);
                  setSearch('');
                }}
                className="w-full text-left px-3 py-2 text-sm text-[#2D5016] hover:bg-[#F0F4EC] border-b border-[#D4E0CC] font-medium"
              >
                Bruk «{search.trim()}»
              </button>
            )}
          {filtered.length === 0 ? (
            <p className="px-3 py-2 text-xs text-[#8FA882]">Ingen treff</p>
          ) : (
            filtered.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={opt.value === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  select(opt);
                }}
                className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-[#F0F4EC] ${
                  opt.value === value
                    ? 'font-medium text-[#2D5016] bg-[#F0F4EC]'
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
  );
}
