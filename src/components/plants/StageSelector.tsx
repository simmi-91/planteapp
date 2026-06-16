'use client';

import { GrowthStage, GROWTH_STAGES } from '@/lib/types';

interface StageSelectorProps {
  value: GrowthStage;
  onChange: (s: GrowthStage) => void;
  geminiSuggested?: GrowthStage;
}

export function StageSelector({ value, onChange, geminiSuggested }: StageSelectorProps) {
  const suggestedLabel = geminiSuggested
    ? GROWTH_STAGES.find((s) => s.value === geminiSuggested)?.label
    : null;

  return (
    <div className="flex flex-col gap-2">
      {geminiSuggested && suggestedLabel && (
        <p className="text-xs text-[#7BAE4F] font-medium">
          ✨ Gemini foreslår: {suggestedLabel}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {GROWTH_STAGES.map((stage) => (
          <button
            key={stage.value}
            type="button"
            onClick={() => onChange(stage.value)}
            className={`py-2 px-2 rounded-lg text-sm font-medium border transition-colors ${
              value === stage.value
                ? 'bg-[#2D5016] text-white border-[#2D5016]'
                : 'bg-white text-[#2D5016] border-[#D4E0CC] hover:bg-[#F0F4EC]'
            }`}
          >
            {stage.label}
          </button>
        ))}
      </div>
    </div>
  );
}
