'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles, Loader2, Check, Info } from 'lucide-react';
import { DailySummaryResponse } from '@/lib/gemini/types';

export type BatchActionItem = { id: string; plantName: string; dayLabel: string };

export type BatchAction = {
  label: string;
  taskIds: string[];
  pullTaskIds: string[];
  daysFromToday: number;
  /** Every task this action covers (both taskIds and pullTaskIds), for the "which tasks" info list. */
  items: BatchActionItem[];
};

type SortBy = 'oppgave' | 'plante' | 'plass';

interface DailySummaryCardProps {
  summary: DailySummaryResponse | null;
  loading: boolean;
  sortBy?: SortBy;
  batchActions?: BatchAction[];
  onBatchSnooze?: (action: BatchAction) => Promise<void>;
  onBatchToday?: (action: BatchAction) => Promise<void>;
  mode?: 'idag' | 'kommende';
}

export function DailySummaryCard({
  summary,
  loading,
  sortBy = 'oppgave',
  batchActions = [],
  onBatchSnooze,
  onBatchToday,
  mode = 'idag',
}: DailySummaryCardProps) {
  const storageKey = `batch-done-v1-${new Date().toISOString().slice(0, 10)}`;

  const [open, setOpen] = useState(true);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [infoOpenLabel, setInfoOpenLabel] = useState<string | null>(null);
  const [doneActions, setDoneActions] = useState<Set<string>>(() => {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('batch-done-v1-') && key !== storageKey) {
          localStorage.removeItem(key);
          i--;
        }
      }
      const stored = localStorage.getItem(storageKey);
      return new Set(stored ? JSON.parse(stored) : []);
    } catch {
      return new Set();
    }
  });

  if (!loading && !summary) return null;

  // Merge live batch actions with persisted done labels so confirmations survive navigation
  const allBatchLabels = new Set([
    ...batchActions.map((a) => a.label),
    ...doneActions,
  ]);

  const hasContent = (() => {
    if (!summary) return loading;
    if (mode === 'kommende') return !!summary.upcoming;
    if (sortBy === 'plass') return allBatchLabels.size > 0;
    return !!(summary.indoor || summary.outdoor);
  })();

  if (!hasContent && !loading) return null;

  function todayKey(label: string) { return label + '|idag'; }

  async function handleBatch(action: BatchAction) {
    if (!onBatchSnooze) return;
    setLoadingAction(action.label);
    try {
      await onBatchSnooze(action);
      setDoneActions((prev) => {
        const next = new Set([...prev, action.label]);
        try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch {}
        return next;
      });
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleToday(action: BatchAction) {
    if (!onBatchToday) return;
    setLoadingAction(todayKey(action.label));
    try {
      await onBatchToday(action);
      setDoneActions((prev) => {
        const next = new Set([...prev, todayKey(action.label)]);
        try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch {}
        return next;
      });
    } finally {
      setLoadingAction(null);
    }
  }

  const bodyText = (() => {
    if (!summary) return null;
    if (mode === 'kommende') return summary.upcoming;
    if (sortBy === 'plass') return null;
    const parts = [summary.indoor, summary.outdoor].filter(Boolean);
    return parts.join(' ') || null;
  })();

  return (
    <div className="mb-4 bg-[#F0F4EC] rounded-xl border border-[#D4E0CC] overflow-hidden">
      <button
        className="flex items-center gap-2 w-full text-left px-3 py-2.5"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        {loading && !summary ? (
          <Loader2 size={14} className="text-[#7BAE4F] animate-spin shrink-0" />
        ) : (
          <Sparkles size={14} className="text-[#7BAE4F] shrink-0" />
        )}
        <span className="flex-1 text-xs font-semibold text-[#2D5016]">
          {mode === 'kommende' ? 'Fremover' : 'Dagens oversikt'}
        </span>
        {open ? (
          <ChevronUp size={14} className="text-[#8FA882]" />
        ) : (
          <ChevronDown size={14} className="text-[#8FA882]" />
        )}
      </button>

      {open && (
        <div className="px-3 pb-3 flex flex-col gap-2">
          {loading && !summary && (
            <p className="text-xs text-[#8FA882] italic">Laster sammendrag…</p>
          )}
          {bodyText && (
            <p className="text-xs text-[#4A7C2F] leading-relaxed">{bodyText}</p>
          )}
          {allBatchLabels.size > 0 && mode === 'idag' && (
            <div className="flex flex-col gap-1.5 mt-1">
              {[...allBatchLabels].map((label) => {
                const action = batchActions.find((a) => a.label === label);
                const donePush = doneActions.has(label);
                const donePull = doneActions.has(todayKey(label));
                const hasPull = (action?.pullTaskIds?.length ?? 0) > 0;

                if (donePush) return (
                  <div key={label} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#E8F0E0] border border-[#C5D9B8]">
                    <Check size={13} className="text-[#7BAE4F] shrink-0" />
                    <span className="text-xs text-[#4A7C2F]">{label.replace('Samle', 'Samlet')}</span>
                  </div>
                );

                if (donePull) return (
                  <div key={label} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#E8F0E0] border border-[#C5D9B8]">
                    <Check size={13} className="text-[#7BAE4F] shrink-0" />
                    <span className="text-xs text-[#4A7C2F]">{label.replace('Samle', 'Gjør').replace(/ til .+? \(/, ' i dag (')}</span>
                  </div>
                );

                if (!action) return null;
                const infoOpen = infoOpenLabel === label;

                return (
                  <div key={label} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleBatch(action)}
                      disabled={loadingAction !== null}
                      className="flex items-center gap-2 flex-1 min-w-0 px-3 py-2 bg-white rounded-lg border border-[#D4E0CC] text-left hover:bg-[#E8F0E0] transition-colors disabled:opacity-50"
                    >
                      {loadingAction === label ? (
                        <Loader2 size={13} className="text-[#7BAE4F] animate-spin shrink-0" />
                      ) : (
                        <span className="text-[#7BAE4F] text-sm shrink-0">→</span>
                      )}
                      <span className="text-xs text-[#2D5016] truncate">{label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInfoOpenLabel((cur) => (cur === label ? null : label))}
                      aria-expanded={infoOpen}
                      aria-label={infoOpen ? 'Skjul hvilke oppgaver dette gjelder' : 'Vis hvilke oppgaver dette gjelder'}
                      className={`shrink-0 p-2 rounded-lg border transition-colors ${
                        infoOpen
                          ? 'bg-[#E8F0E0] border-[#7BAE4F] text-[#2D5016]'
                          : 'bg-white border-[#D4E0CC] text-[#8FA882] hover:bg-[#E8F0E0] hover:text-[#2D5016]'
                      }`}
                    >
                      <Info size={13} />
                    </button>
                    {hasPull && onBatchToday && (
                      <button
                        onClick={() => handleToday(action)}
                        disabled={loadingAction !== null}
                        className="shrink-0 px-3 py-2 bg-white rounded-lg border border-[#D4E0CC] text-xs text-[#8FA882] hover:bg-[#E8F0E0] hover:text-[#2D5016] transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        {loadingAction === todayKey(label) ? (
                          <Loader2 size={13} className="text-[#7BAE4F] animate-spin" />
                        ) : 'Gjør i dag'}
                      </button>
                    )}
                  </div>
                  {infoOpen && (
                    <div className="ml-1 pl-3 border-l-2 border-[#D4E0CC] flex flex-col gap-0.5 py-0.5">
                      {action.items.map((item) => (
                        <p key={item.id} className="text-[11px] text-[#8FA882] truncate">
                          {item.plantName} <span className="text-[#B8C9A8]">· {item.dayLabel}</span>
                        </p>
                      ))}
                    </div>
                  )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
