'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

interface SnoozeDialogProps {
  open: boolean;
  onClose: () => void;
  snoozeDefaultDays: number;
  onConfirm: (days: number, note?: string) => void;
  onDelete?: () => void;
}

const DAYS_OPTIONS = [1, 2, 3] as const;

export function SnoozeDialog({
  open,
  onClose,
  snoozeDefaultDays,
  onConfirm,
  onDelete,
}: SnoozeDialogProps) {
  const [days, setDays] = useState<number>(
    ([1, 2, 3] as number[]).includes(snoozeDefaultDays) ? snoozeDefaultDays : 2
  );
  const [note, setNote] = useState('');

  function handleConfirm() {
    onConfirm(days, note.trim() || undefined);
    setNote('');
    onClose();
  }

  function handleClose() {
    setNote('');
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Utsett oppgave</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-1">
          <div role="group" aria-label="Antall dager" className="flex gap-2">
            {DAYS_OPTIONS.map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                aria-pressed={days === d}
                className={`flex-1 rounded-lg py-2 text-sm font-medium border transition-colors ${
                  days === d
                    ? 'bg-[#2D5016] text-white border-[#2D5016]'
                    : 'bg-white text-[#2D5016] border-[#D4E0CC] hover:bg-[#F0F4EC]'
                }`}
              >
                {d} dag{d > 1 ? 'er' : ''}
              </button>
            ))}
          </div>

          <Textarea
            aria-label="Notat"
            placeholder="Legg til et notat…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-16 resize-none"
          />
        </div>

        <div className="flex flex-col gap-2 pt-2">
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={handleClose}>
              Avbryt
            </Button>
            <Button
              className="flex-1 bg-[#2D5016] text-white hover:bg-[#2D5016]/80"
              onClick={handleConfirm}
            >
              Utsett
            </Button>
          </div>
          {onDelete && (
            <Button
              variant="outline"
              className="w-full text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
              onClick={() => { onDelete(); onClose(); }}
            >
              Slett oppgave
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
