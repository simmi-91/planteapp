'use client';

import { SoapDispenserDroplet } from 'lucide-react';
import { Fertilizer } from '@/lib/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export const NO_CAN = '__ingen-kanne__';

interface WateringCanSelectorProps {
  fertilizers: Fertilizer[];
  value: string;
  onChange: (value: string) => void;
}

/**
 * Declares what's currently in the physical watering can, for plants being
 * fertilized on the go rather than per the plan's individual recommendation.
 * When set, a single tap on a gjødsling task in this section fertilizes AND
 * waters using this fertilizer, instead of opening the check-in dialog.
 */
export function WateringCanSelector({ fertilizers, value, onChange }: WateringCanSelectorProps) {
  const liquidFertilizers = fertilizers.filter((f) => f.type === 'flytende' && f.active);

  if (liquidFertilizers.length === 0) return null;

  return (
    <div className="flex items-center gap-2 px-2.5 py-1.5 mb-1 rounded-lg bg-blue-50 border border-blue-100">
      <SoapDispenserDroplet size={15} className="text-blue-500 shrink-0" aria-hidden="true" />
      <span className="text-xs font-medium text-[#2D5016] shrink-0">Kannen er fylt med</span>
      <Select
        value={value}
        onValueChange={(v) => onChange(v ?? NO_CAN)}
        items={{
          [NO_CAN]: 'Ingen kanne',
          ...Object.fromEntries(liquidFertilizers.map((f) => [f.id, f.name])),
        }}
      >
        <SelectTrigger className="flex-1 min-w-0 h-8">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_CAN}>Ingen kanne</SelectItem>
          {liquidFertilizers.map((f) => (
            <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
