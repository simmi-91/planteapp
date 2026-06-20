'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  PlantLifecycleEvent,
  PlantLifecycleEventType,
  LIFECYCLE_EVENT_LABELS,
} from '@/lib/types';
import { formatLifecycleDate, toISODate } from '@/lib/utils/dates';

const EVENT_TYPE_ORDER: PlantLifecycleEventType[] = [
  'sådd-inn', 'sådd-ute', 'kjøpt', 'stikling', 'deling', 'avlegger',
  'plantet-ut', 'priklet', 'ompottet',
  'spire', 'ungplante', 'voksen', 'blomstring', 'frøsetting',
  'dvale', 'vekststart',
  'høstet', 'annet',
];

interface LifecycleHistoryEditorProps {
  value: PlantLifecycleEvent[];
  onChange: (events: PlantLifecycleEvent[]) => void;
}

export function LifecycleHistoryEditor({ value, onChange }: LifecycleHistoryEditorProps) {
  const [adding, setAdding] = useState(false);
  const [newType, setNewType] = useState<PlantLifecycleEventType>('sådd-inn');
  const [newPrecision, setNewPrecision] = useState<'day' | 'month'>('day');
  const [newDate, setNewDate] = useState(toISODate(new Date()));
  const [newNotes, setNewNotes] = useState('');

  const sorted = [...value].sort((a, b) => a.date.localeCompare(b.date));

  function handleAdd() {
    if (!newDate) return;
    const date = newPrecision === 'month' ? newDate + '-01' : newDate;
    const event: PlantLifecycleEvent = {
      type: newType,
      date,
      datePrecision: newPrecision,
      notes: (newType === 'annet' || newNotes.trim()) ? newNotes.trim() || undefined : undefined,
    };
    onChange([...value, event]);
    setAdding(false);
    setNewType('sådd-inn');
    setNewPrecision('day');
    setNewDate(toISODate(new Date()));
    setNewNotes('');
  }

  function handleRemove(index: number) {
    const original = sorted[index];
    onChange(value.filter((e) => e !== original));
  }

  function handlePrecisionChange(p: 'day' | 'month') {
    setNewPrecision(p);
    setNewDate(p === 'month' ? toISODate(new Date()).slice(0, 7) : toISODate(new Date()));
  }

  return (
    <div className="flex flex-col gap-2">
      {sorted.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {sorted.map((event, i) => (
            <li
              key={i}
              className="flex items-start justify-between gap-2 bg-[#F0F4EC] rounded-lg px-3 py-2"
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-sm font-medium text-[#2D5016]">
                  {LIFECYCLE_EVENT_LABELS[event.type]}
                </span>
                <span className="text-xs text-[#8FA882]">
                  {formatLifecycleDate(event.date, event.datePrecision)}
                </span>
                {event.notes && (
                  <span className="text-xs text-[#5A7A40] italic">{event.notes}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleRemove(i)}
                className="shrink-0 mt-0.5 text-[#8FA882] hover:text-red-500 transition-colors"
                aria-label="Fjern hendelse"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <div className="flex flex-col gap-3 bg-white border border-[#D4E0CC] rounded-xl p-3">
          <Select
            value={newType}
            onValueChange={(v) => setNewType(v as PlantLifecycleEventType)}
            items={Object.fromEntries(EVENT_TYPE_ORDER.map((t) => [t, LIFECYCLE_EVENT_LABELS[t]]))}
          >
            <SelectTrigger className="w-full h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EVENT_TYPE_ORDER.map((t) => (
                <SelectItem key={t} value={t}>
                  {LIFECYCLE_EVENT_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              {(['day', 'month'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePrecisionChange(p)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    newPrecision === p
                      ? 'bg-[#2D5016] text-white border-[#2D5016]'
                      : 'bg-white text-[#2D5016] border-[#D4E0CC] hover:bg-[#F0F4EC]'
                  }`}
                >
                  {p === 'day' ? 'Eksakt dato' : 'Bare måneden'}
                </button>
              ))}
            </div>
            <input
              type={newPrecision === 'month' ? 'month' : 'date'}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#D4E0CC] px-3 text-sm text-[#2D5016] bg-white focus:outline-none focus:ring-2 focus:ring-[#7BAE4F]"
            />
          </div>

          <Textarea
            placeholder={newType === 'annet' ? 'Beskriv hendelsen…' : 'Merknad (valgfritt)…'}
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            className="min-h-14 resize-none text-sm"
          />

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1 h-9 text-sm"
              onClick={() => setAdding(false)}
            >
              Avbryt
            </Button>
            <Button
              type="button"
              onClick={handleAdd}
              disabled={!newDate || (newType === 'annet' && !newNotes.trim())}
              className="flex-1 h-9 text-sm bg-[#2D5016] text-white hover:bg-[#2D5016]/80 disabled:opacity-40"
            >
              Legg til
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex items-center gap-1.5 text-sm text-[#7BAE4F] hover:text-[#2D5016] transition-colors self-start"
        >
          <Plus size={14} />
          Legg til hendelse
        </button>
      )}
    </div>
  );
}
