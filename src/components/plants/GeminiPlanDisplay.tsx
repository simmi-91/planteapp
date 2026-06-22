'use client';

import { useState, useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { GeminiPlan } from '@/lib/types';

const MONTH_NAMES = [
  'Januar', 'Februar', 'Mars', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Desember',
];

interface GeminiPlanDisplayProps {
  plan?: GeminiPlan;
  isLoading: boolean;
}

export function GeminiPlanDisplay({ plan, isLoading }: GeminiPlanDisplayProps) {
  const [expanded, setExpanded] = useState(false);
  const wasLoading = useRef(false);
  useEffect(() => {
    if (wasLoading.current && !isLoading && plan) setExpanded(true);
    wasLoading.current = isLoading;
  }, [isLoading, plan]);

  if (isLoading) {
    return (
      <div className="bg-white border border-[#D4E0CC] rounded-xl p-4 flex items-center gap-2">
        <Sparkles size={16} className="text-[#7BAE4F] animate-pulse" />
        <span className="text-sm text-[#8FA882]">Genererer pleieplan med Gemini…</span>
      </div>
    );
  }

  if (!plan) return null;

  return (
    <div className="bg-white border border-[#D4E0CC] rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-[#7BAE4F]" />
          <span className="text-sm font-semibold text-[#2D5016]">Gemini pleieplan</span>
        </div>
        {expanded ? (
          <ChevronUp size={16} className="text-[#8FA882]" />
        ) : (
          <ChevronDown size={16} className="text-[#8FA882]" />
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-4 flex flex-col gap-4 border-t border-[#D4E0CC] pt-3">
          {/* Watering */}
          <div>
            <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-1">
              Vanning
            </h3>
            <p className="text-sm text-[#2D5016]">
              Hver {plan.wateringIntervalDays}. dag
            </p>
            {plan.wateringNotes && (
              <p className="text-xs text-[#8FA882] mt-0.5">{plan.wateringNotes}</p>
            )}
          </div>

          {/* Fertilizing */}
          <div>
            <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-1">
              Gjødsling
            </h3>
            <p className="text-sm text-[#2D5016]">
              Hver {plan.fertilizingIntervalDays}. dag — {plan.fertilizingRecommendedType}
            </p>
            {plan.fertilizingDosageNote && (
              <p className="text-xs text-[#8FA882] mt-0.5">{plan.fertilizingDosageNote}</p>
            )}
          </div>

          {/* Repotting */}
          {plan.repottingDates && plan.repottingDates.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-1">
                Ompotting
              </h3>
              <ul className="flex flex-col gap-0.5">
                {plan.repottingDates.map((d) => (
                  <li key={d} className="text-sm text-[#2D5016]">{d}</li>
                ))}
              </ul>
              {plan.repottingNotes && (
                <p className="text-xs text-[#8FA882] mt-0.5">{plan.repottingNotes}</p>
              )}
            </div>
          )}

          {/* Hypping */}
          {plan.hyppingDates && plan.hyppingDates.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-1">
                Hypping
              </h3>
              <ul className="flex flex-col gap-0.5">
                {plan.hyppingDates.map((d) => (
                  <li key={d} className="text-sm text-[#2D5016]">{d}</li>
                ))}
              </ul>
              {plan.hyppingNotes && (
                <p className="text-xs text-[#8FA882] mt-0.5">{plan.hyppingNotes}</p>
              )}
            </div>
          )}

          {/* Misting */}
          {plan.mistingIntervalDays && (
            <div>
              <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-1">
                Sprøyting av blader
              </h3>
              <p className="text-sm text-[#2D5016]">Hver {plan.mistingIntervalDays}. dag</p>
              {plan.mistingNotes && (
                <p className="text-xs text-[#8FA882] mt-0.5">{plan.mistingNotes}</p>
              )}
            </div>
          )}

          {/* Pruning */}
          {plan.pruningDates && plan.pruningDates.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-1">
                Beskjæring
              </h3>
              <ul className="flex flex-col gap-0.5">
                {plan.pruningDates.map((d) => (
                  <li key={d} className="text-sm text-[#2D5016]">{d}</li>
                ))}
              </ul>
              {plan.pruningNotes && (
                <p className="text-xs text-[#8FA882] mt-0.5">{plan.pruningNotes}</p>
              )}
            </div>
          )}

          {/* Hardening */}
          {plan.hardeningSchedule && (
            <div>
              <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-1">
                Herding
              </h3>
              <p className="text-sm text-[#2D5016]">{plan.hardeningSchedule}</p>
            </div>
          )}

          {/* Annual plan */}
          {plan.annualPlan && plan.annualPlan.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-2">
                Årsplan
              </h3>
              <div className="flex flex-col gap-2">
                {plan.annualPlan.map((entry) => (
                  <div key={entry.month} className="flex gap-2">
                    <span className="text-xs font-medium text-[#7BAE4F] w-20 flex-shrink-0">
                      {MONTH_NAMES[entry.month - 1]}
                    </span>
                    <div>
                      <p className="text-sm text-[#2D5016]">{entry.action}</p>
                      {entry.notes && (
                        <p className="text-xs text-[#8FA882]">{entry.notes}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Seasonal adjustments */}
          {plan.seasonalAdjustments && plan.seasonalAdjustments.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-2">
                Sesongvariasjoner
              </h3>
              <div className="flex flex-col gap-1.5">
                {plan.seasonalAdjustments.map((adj, i) => (
                  <div key={i} className="text-xs text-[#8FA882]">
                    <span className="font-medium text-[#2D5016]">
                      {adj.months.map((m) => MONTH_NAMES[m - 1]).join(', ')}:
                    </span>{' '}
                    vanning hver {adj.wateringIntervalDays}. dag
                    {adj.fertilizingIntervalDays
                      ? `, gjødsling hver ${adj.fertilizingIntervalDays}. dag`
                      : ''}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* General notes */}
          {plan.generalNotes && (
            <div>
              <h3 className="text-xs font-bold text-[#2D5016] uppercase tracking-wide mb-1">
                Generelle råd
              </h3>
              <p className="text-sm text-[#8FA882]">{plan.generalNotes}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
