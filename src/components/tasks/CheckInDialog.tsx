'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TaskType, Fertilizer, FertilizerType, Role } from '@/lib/types';
import { toISODate } from '@/lib/utils/dates';
import { findRecommendedFertilizer } from '@/lib/utils/fertilizer';
import { useSettingsStore } from '@/lib/store/settingsStore';

const TASK_LABELS: Record<TaskType, string> = {
  vanning: 'vanning',
  gjødsling: 'gjødsling',
  ompotting: 'ompotting',
  hypping: 'hypping',
  sprøyting: 'bladdusj',
  beskjæring: 'beskjæring',
  'vekk-opp': 'vekk-opp-påminnelse',
};

const ROLE_LABELS: Record<Role, string> = {
  hovednæring: 'Hovednæring',
  biostimulant: 'Biostimulant',
  jordforbedrer: 'Jordforbedrer',
  supplement: 'Supplement',
  kalsiumkilde: 'Kalsiumkilde',
};

const TYPE_LABELS: Record<FertilizerType, string> = {
  granulat: 'Granulat',
  flytende: 'Flytende',
  annet: 'Annet',
};

const TYPE_ORDER: FertilizerType[] = ['flytende', 'granulat', 'annet'];

interface CheckInDialogProps {
  open: boolean;
  onClose: () => void;
  taskType: TaskType;
  fertilizers?: Fertilizer[];
  /** The plant's recommended fertilizer (geminiPlan.fertilizingRecommendedType), matched to a Fertilizer by name. */
  recommendedFertilizerType?: string;
  onConfirm: (note?: string, fertilizerUsed?: string, date?: string, alsoWater?: boolean) => void;
}

export function CheckInDialog({
  open,
  onClose,
  taskType,
  fertilizers,
  recommendedFertilizerType,
  onConfirm,
}: CheckInDialogProps) {
  const defaultFertilizerId = useSettingsStore((s) => s.settings.defaultFertilizerId);

  const recommendedFert = findRecommendedFertilizer(fertilizers, recommendedFertilizerType);
  // Only meaningful for gjødsling — the field is hidden for every other task
  // type, so defaulting it there would silently attach the standard
  // fertilizer to e.g. a vanning log entry that never showed a fertilizer picker.
  const initialFertilizerId =
    taskType === 'gjødsling' ? recommendedFert?.id ?? defaultFertilizerId ?? '' : '';

  const [note, setNote] = useState('');
  const [fertilizerUsed, setFertilizerUsed] = useState(initialFertilizerId);
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [alsoWater, setAlsoWater] = useState(true);

  const selectedFert = fertilizers?.find((f) => f.id === fertilizerUsed);
  const showRoleMismatch =
    !!recommendedFert &&
    !!selectedFert &&
    selectedFert.id !== recommendedFert.id &&
    selectedFert.role !== recommendedFert.role;

  const sortedFertilizers = fertilizers
    ? [...fertilizers].sort((a, b) => {
        const typeDiff = TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type);
        if (typeDiff !== 0) return typeDiff;
        return a.name.localeCompare(b.name, 'nb');
      })
    : undefined;

  const fertilizerGroups = sortedFertilizers
    ? TYPE_ORDER.map((type) => ({
        type,
        items: sortedFertilizers.filter((f) => f.type === type),
      })).filter((g) => g.items.length > 0)
    : [];

  function handleConfirm() {
    const todayISO = toISODate(new Date());
    onConfirm(
      note.trim() || undefined,
      taskType === 'gjødsling' ? fertilizerUsed || undefined : undefined,
      date !== todayISO ? date : undefined,
      taskType === 'gjødsling' ? alsoWater : undefined,
    );
    setNote('');
    setFertilizerUsed(initialFertilizerId);
    setDate(toISODate(new Date()));
    setAlsoWater(true);
    onClose();
  }

  function handleClose() {
    setNote('');
    setFertilizerUsed(initialFertilizerId);
    setDate(toISODate(new Date()));
    setAlsoWater(true);
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Marker som {TASK_LABELS[taskType]}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-1">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="checkin-date" className="text-sm text-[#2D5016] font-medium">Dato</label>
            <Input
              id="checkin-date"
              type="date"
              value={date}
              max={toISODate(new Date())}
              onChange={(e) => setDate(e.target.value)}
              className="h-9"
            />
          </div>
          <Textarea
            aria-label="Notat"
            placeholder="Legg til et notat…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-20 resize-none"
          />

          {taskType === 'gjødsling' && sortedFertilizers && sortedFertilizers.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm text-[#2D5016] font-medium">Gjødsel brukt</label>
              <Select
                value={fertilizerUsed}
                onValueChange={(v) => setFertilizerUsed(v ?? '')}
                items={Object.fromEntries(sortedFertilizers.map((f) => [f.id, f.name]))}
              >
                <SelectTrigger className="w-full h-9">
                  <SelectValue placeholder="Velg gjødsel…" />
                </SelectTrigger>
                <SelectContent>
                  {fertilizerGroups.map((group) => (
                    <SelectGroup key={group.type}>
                      <SelectLabel>{TYPE_LABELS[group.type]}</SelectLabel>
                      {group.items.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name}
                          {f.id === recommendedFert?.id ? ' · Anbefalt' : ` · ${ROLE_LABELS[f.role]}`}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              {showRoleMismatch && selectedFert && recommendedFert && (
                <p className="text-xs text-amber-600">
                  {selectedFert.name} er {ROLE_LABELS[selectedFert.role].toLowerCase()}, ikke{' '}
                  {ROLE_LABELS[recommendedFert.role].toLowerCase()} — dekker ikke nødvendigvis
                  samme behov som {recommendedFert.name}.
                </p>
              )}
            </div>
          )}
          {taskType === 'gjødsling' && (
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alsoWater}
                onChange={(e) => setAlsoWater(e.target.checked)}
                className="w-4 h-4 rounded accent-[#2D5016]"
              />
              <span className="text-sm text-[#2D5016]">Loggfør vanning</span>
            </label>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Avbryt
          </Button>
          <Button
            className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80"
            onClick={handleConfirm}
          >
            Bekreft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
