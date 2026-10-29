import { useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet, HandedRow } from '../components';
import { aiErrorText, draftAiPlan, generateAiPlan, monthName, useApplyAiPlan, type AiPlan, type DiffItem, type DraftInput, type PlanTask } from '../lib/aiPlan';
import { useHandedness } from '../lib/hooks';
import { formatDate } from '../lib/plants';
import { capitalize } from '../lib/tasks';
import { taskTypes } from '../lib/taskTypes';

/**
 * Knappen «Lag AI-plan» / «Lag ny plan» i pleieplan-kortet, med arket.
 * Bruk: <AiPlanButton plantId={p.id} plantName={p.name} aiPlanAt={data.aiPlanAt} today={today} />
 */
export function AiPlanButton({ plantId, plantName, aiPlanAt, today }: { plantId: string; plantName: string; aiPlanAt?: string | null; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 border-t border-muted pt-3">
      <HandedRow
        actions={
          <button onClick={() => setOpen(true)} className="flex min-h-11 items-center gap-1 rounded-full bg-muted pr-4 pl-3 text-sm font-medium">
            <Sparkles size={16} aria-hidden /> {aiPlanAt ? 'Lag ny plan' : 'Lag AI-plan'}
          </button>
        }
      >
        <p className="text-sm text-subtle">{aiPlanAt ? `AI-plan fra ${formatDate(aiPlanAt, today)}` : 'Få intervaller tilpasset arten og der den står.'}</p>
      </HandedRow>
      {open && <AiPlanSheet plantId={plantId} plantName={plantName} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Forslag fra AI som forskjell mot nåværende plan. Ingenting lagres før «Bruk planen». `reason` er f.eks. id til milepælen som utløste det. */
export function AiPlanSheet({ plantId, plantName, reason, onClose }: { plantId: string; plantName: string; reason?: string; onClose: () => void }) {
  const left = useHandedness() === 'left';
  const query = useQuery({
    queryKey: ['ai-plan', plantId, reason ?? ''],
    queryFn: () => generateAiPlan(plantId, reason),
    // Hvert kall bruker AI-kvote: aldri hent på nytt av seg selv
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const apply = useApplyAiPlan(plantId);
  const [unchecked, setUnchecked] = useState<PlanTask[]>([]);

  const diff = query.data?.diff ?? [];
  const p = query.data?.proposal;
  const changed = diff.filter((d) => d.changed);
  const parts = changed.map((d) => d.part).filter((t) => !unchecked.includes(t));
  const toggle = (t: PlanTask) => setUnchecked((u) => (u.includes(t) ? u.filter((x) => x !== t) : [...u, t]));

  return (
    <BottomSheet title={`AI-plan: ${plantName}`} onClose={onClose}>
      <h2 className="text-lg font-semibold">Ny pleieplan</h2>
      <p className="mb-4 truncate text-sm text-subtle">{plantName}</p>

      {query.isPending ? (
        <div className="space-y-3" aria-live="polite">
          <p className="flex items-center gap-2 text-sm">
            <Sparkles size={16} aria-hidden className="animate-pulse" /> Spør AI …
          </p>
          <div className="h-16 animate-pulse rounded-2xl bg-muted" />
          <div className="h-16 animate-pulse rounded-2xl bg-muted" />
        </div>
      ) : query.isError ? (
        <div role="alert" className="rounded-2xl bg-alert-bg p-3 text-sm text-alert">
          <p>{aiErrorText(query.error)}</p>
          <button onClick={() => query.refetch()} className="mt-2 min-h-11 rounded-full bg-surface px-4 font-medium">
            Prøv igjen
          </button>
        </div>
      ) : (
        p && (
          <div className="space-y-4 text-sm">
            {changed.length === 0 ? (
              <p className="rounded-2xl bg-accent p-3">Planen er som før. Du kan likevel lagre notatene og årsplanen.</p>
            ) : (
              <ul className="space-y-2">
                {changed.map((d) => (
                  <li key={d.part}>
                    <DiffRow item={d} checked={!unchecked.includes(d.part)} onToggle={() => toggle(d.part)} />
                  </li>
                ))}
              </ul>
            )}
            {diff
              .filter((d) => !d.changed && d.reason)
              .map((d) => (
                <p key={d.part} className="text-subtle">
                  {taskTypes[d.part].label}: uendret ({d.to}). {d.reason}
                </p>
              ))}
            {!diff.some((d) => d.part === 'dusjing') && p.misting.reason && (
              <p className="text-subtle">Dusjing: trengs ikke. {p.misting.reason}</p>
            )}

            {p.recommendedFertilizerName && (
              <div className="rounded-2xl bg-bg p-3">
                <p className="font-medium">Gjødsel: {p.recommendedFertilizerName}</p>
                {p.fertilizerDose && <p>{p.fertilizerDose}</p>}
                {p.fertilizerReason && <p className="text-subtle">{p.fertilizerReason}</p>}
              </div>
            )}
            {p.notes && (
              <div>
                <p className="text-xs font-semibold text-subtle uppercase">Råd</p>
                <p className="whitespace-pre-line">{p.notes}</p>
              </div>
            )}
            {p.annualPlan.length > 0 && (
              <details>
                <summary className="min-h-9 cursor-pointer font-medium">Årsplan</summary>
                <ul className="mt-1 space-y-1">
                  {[...p.annualPlan]
                    .sort((a, b) => a.month - b.month)
                    .map((a, i) => (
                      <li key={i}>
                        <span className="text-subtle">{capitalize(monthName(a.month))}:</span> {a.action}
                      </li>
                    ))}
                </ul>
              </details>
            )}
            {apply.isError && <p className="text-alert">{aiErrorText(apply.error)}</p>}
          </div>
        )
      )}

      <div className={`mt-5 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
        <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
          Avbryt
        </button>
        <button
          type="button"
          disabled={!p || apply.isPending}
          onClick={() => p && apply.mutate({ proposal: p, parts }, { onSuccess: onClose })}
          className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-50"
        >
          {apply.isPending ? 'Lagrer …' : 'Bruk planen'}
        </button>
      </div>
    </BottomSheet>
  );
}

function DiffRow({ item: d, checked, onToggle }: { item: DiffItem; checked: boolean; onToggle: () => void }) {
  const { label, icon: Icon } = taskTypes[d.part];
  // Avkrysningen på tommelsiden; teksten venstrestilt
  const left = useHandedness() === 'left';
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-2xl bg-bg p-3 ${left ? 'flex-row-reverse' : ''} ${checked ? '' : 'opacity-60'}`}>
      <span className="min-w-0 flex-1">
        <span className="block">
          <Icon size={14} aria-hidden className="mr-1 inline align-[-2px]" />
          <span className="font-medium">{label}:</span> {d.from} → <span className="font-medium">{d.to}</span>
        </span>
        {d.reason && <span className="block text-subtle">{d.reason}</span>}
        {d.resetsLearning && <span className="block text-xs text-subtle">Læringen nullstilles.</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={onToggle} aria-label={`Ta i bruk ny ${label.toLowerCase()}`} className="mt-0.5 size-5 shrink-0 accent-current" />
    </label>
  );
}

/**
 * «Foreslå plan med AI» i skjemaet for ny plante. Sender skjemadataene (ikke plante-id) og gir forslaget til `onPlan`,
 * som fyller intervallfeltene. Ingenting lagres før planten lagres. `input` gir en feilmelding som tekst hvis noe mangler.
 */
export function AiDraftButton({ input, onPlan }: { input: () => DraftInput | string; onPlan: (p: AiPlan) => void }) {
  const [state, setState] = useState<{ busy: boolean; error: string | null; notes: string | null }>({ busy: false, error: null, notes: null });
  async function run() {
    const data = input();
    if (typeof data === 'string') return setState({ busy: false, error: data, notes: null });
    setState({ busy: true, error: null, notes: null });
    try {
      const { proposal } = await draftAiPlan(data);
      onPlan(proposal);
      const misting = proposal.misting.needed ? null : proposal.misting.reason && `Dusjing: trengs ikke. ${proposal.misting.reason}`;
      setState({ busy: false, error: null, notes: [proposal.wateringReason, misting, proposal.notes].filter(Boolean).join('\n') });
    } catch (err) {
      setState({ busy: false, error: aiErrorText(err), notes: null });
    }
  }
  return (
    <div className="space-y-2">
      <HandedRow
        actions={
          <button type="button" onClick={run} disabled={state.busy} className="flex min-h-11 items-center gap-1 rounded-full bg-muted pr-4 pl-3 text-sm font-medium disabled:opacity-60">
            <Sparkles size={16} aria-hidden className={state.busy ? 'animate-pulse' : ''} /> {state.busy ? 'Spør AI …' : 'Foreslå plan med AI'}
          </button>
        }
      >
        <p className="text-sm text-subtle">Ut fra art, sone og potte.</p>
      </HandedRow>
      {state.error && (
        <p role="alert" className="rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
          {state.error}
        </p>
      )}
      {state.notes && <p className="rounded-2xl bg-accent px-3 py-2 text-sm whitespace-pre-line">{state.notes}</p>}
    </div>
  );
}
