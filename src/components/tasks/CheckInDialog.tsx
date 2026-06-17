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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TaskType, Fertilizer } from '@/lib/types';

const TASK_LABELS: Record<TaskType, string> = {
  vanning: 'vanning',
  gjødsling: 'gjødsling',
  ompotting: 'ompotting',
  herding: 'herding',
  stadiesjekk: 'stadiesjekk',
  hypping: 'hypping',
};

interface CheckInDialogProps {
  open: boolean;
  onClose: () => void;
  taskType: TaskType;
  fertilizers?: Fertilizer[];
  onConfirm: (note?: string, fertilizerUsed?: string) => void;
}

export function CheckInDialog({
  open,
  onClose,
  taskType,
  fertilizers,
  onConfirm,
}: CheckInDialogProps) {
  const [note, setNote] = useState('');
  const [fertilizerUsed, setFertilizerUsed] = useState<string | undefined>(undefined);

  function handleConfirm() {
    onConfirm(note.trim() || undefined, fertilizerUsed);
    setNote('');
    setFertilizerUsed(undefined);
    onClose();
  }

  function handleClose() {
    setNote('');
    setFertilizerUsed(undefined);
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Marker som {TASK_LABELS[taskType]}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-1">
          <Textarea
            placeholder="Legg til et notat (valgfritt)…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-20 resize-none"
          />

          {taskType === 'gjødsling' && fertilizers && fertilizers.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm text-[#2D5016] font-medium">Gjødsel brukt (valgfritt)</label>
              <Select value={fertilizerUsed} onValueChange={(v) => setFertilizerUsed(v ?? undefined)}>
                <SelectTrigger className="w-full h-9">
                  <SelectValue placeholder="Velg gjødsel…" />
                </SelectTrigger>
                <SelectContent>
                  {fertilizers.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
