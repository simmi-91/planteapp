'use client';

import { useState } from 'react';
import { Leaf, BellMinus, Sparkles, Loader2, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { CareTask, Plant, Fertilizer } from '@/lib/types';
import { SnoozeDialog } from './SnoozeDialog';
import { CheckInDialog } from './CheckInDialog';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { callGemini } from '@/lib/gemini/client';
import { buildPotFertilizingPrompt } from '@/lib/gemini/prompts';
import { parseGeminiJSON } from '@/lib/gemini/types';
import { formatNorwegianDate } from '@/lib/utils/dates';

type TaskWithPlant = CareTask & {
  plant: Plant;
  locationName: string;
  zoneName: string;
  potName?: string;
};

interface PotAiResponse {
  recommendation: string;
  fertilizerToUse?: string | null;
  dose?: string | null;
  warnings?: string[];
}

interface PotFertilizingGroupProps {
  tasks: TaskWithPlant[];
  fertilizers: Fertilizer[];
  snoozeDefaultDays: number;
  onComplete: (taskId: string, note?: string, fertilizerUsed?: string, date?: string, alsoWater?: boolean) => Promise<void>;
  onSnooze: (taskId: string, days: number, note?: string) => void;
}

export function PotFertilizingGroup({
  tasks,
  fertilizers,
  snoozeDefaultDays,
  onComplete,
  onSnooze,
}: PotFertilizingGroupProps) {
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<PotAiResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const { settings, fertilizers: allFertilizers, pots } = useSettingsStore();
  const { tasks: allTasks } = useTasksStore();
  const allPlants = usePlantsStore((s) => s.plants);

  const firstTask = tasks[0];
  const potId = firstTask.plant.potId;
  const pot = potId ? pots.find((p) => p.id === potId) : undefined;

  const duePlantIds = new Set(tasks.map((t) => t.plantId));
  const otherPotPlants = potId
    ? allPlants.filter((p) => p.potId === potId && !duePlantIds.has(p.id))
    : [];

  // Find the nearest uncompleted fertilizing task for each other pot plant
  const otherPotTaskIds = otherPotPlants.flatMap((p) => {
    const task = allTasks
      .filter((t) => t.plantId === p.id && t.type === 'gjødsling' && !t.completedAt)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    return task ? [task.id] : [];
  });

  function completeAll(note?: string, fertilizerUsed?: string, date?: string, alsoWater?: boolean) {
    tasks.forEach((t) => onComplete(t.id, note, fertilizerUsed, date, alsoWater));
    otherPotTaskIds.forEach((id) => onComplete(id, note, fertilizerUsed, date, alsoWater));
  }

  async function handleAiAdvice() {
    if (aiResult) {
      setAiOpen((v) => !v);
      return;
    }
    setAiOpen(true);
    setAiLoading(true);
    setAiError(null);
    try {
      const plantIds = new Set(tasks.map((t) => t.plantId));
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 60);

      const recentLog = allTasks
        .filter(
          (t) =>
            plantIds.has(t.plantId) &&
            t.type === 'gjødsling' &&
            t.completedAt &&
            new Date(t.completedAt) >= cutoff
        )
        .map((t) => ({
          date: t.completedAt!.slice(0, 10),
          plantName: (() => {
            const p = tasks.find((tt) => tt.plantId === t.plantId)?.plant;
            return p ? (p.commonName ?? p.name) : '';
          })(),
          fertilizerName: t.fertilizerUsed
            ? (allFertilizers.find((f) => f.id === t.fertilizerUsed)?.name ?? t.fertilizerUsed)
            : undefined,
          fertilizerRole: t.fertilizerUsed
            ? (allFertilizers.find((f) => f.id === t.fertilizerUsed)?.role ?? undefined)
            : undefined,
          note: t.note,
        }))
        .sort((a, b) => b.date.localeCompare(a.date));

      const prompt = buildPotFertilizingPrompt({
        potName: firstTask.potName ?? potId ?? 'Ukjent potte',
        potSizeLiters: pot?.sizeLiters,
        zoneName: firstTask.zoneName,
        city: settings.city,
        today: formatNorwegianDate(new Date()),
        plants: tasks.map((t) => ({
          name: t.plant.commonName ?? t.plant.name,
          stage: t.plant.status === 'dvale' ? 'I dvale / vinterhvile' : 'Aktiv / i vekst',
          fertilizingRecommendedType: t.plant.geminiPlan?.fertilizingRecommendedType,
          fertilizingDosageNote: t.plant.geminiPlan?.fertilizingDosageNote,
        })),
        otherPlantsInPot: otherPotPlants.map((p) => ({
          name: p.commonName ?? p.name,
          stage: p.status === 'dvale' ? 'I dvale / vinterhvile' : 'Aktiv / i vekst',
          fertilizingRecommendedType: p.geminiPlan?.fertilizingRecommendedType,
        })),
        recentLog,
        fertilizers: allFertilizers.filter((f) => f.active),
      });

      const text = await callGemini(prompt, settings.geminiModel);
      const result = parseGeminiJSON<PotAiResponse>(text);
      setAiResult(result);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : 'Noe gikk galt med Gemini.');
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <>
      <div className="bg-white rounded-xl border border-[#D4E0CC] shadow-sm overflow-hidden">
        {/* Pot header */}
        <div className="px-3 py-2 bg-[#F0F4EC] border-b border-[#D4E0CC] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#2D5016] truncate">
              {firstTask.potName ?? firstTask.zoneName}
              {pot ? ` · ${pot.sizeLiters}L` : ''}
            </p>
            <p className="text-xs text-[#8FA882] truncate">
              {firstTask.locationName} · {firstTask.zoneName}
            </p>
          </div>
          <span className="text-xs text-[#8FA882] shrink-0">{tasks.length} planter</span>
        </div>

        {/* Plant list */}
        <div className="divide-y divide-[#F0F4EC]">
          {tasks.map((task) => (
            <div key={task.id} className="flex items-start gap-2 px-3 py-2">
              <div className="w-7 h-7 rounded-full overflow-hidden bg-[#F0F4EC] flex items-center justify-center shrink-0 mt-0.5">
                {task.plant.photo ? (
                  <img
                    src={task.plant.photo}
                    alt={task.plant.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Leaf size={13} className="text-[#7BAE4F]" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm text-[#2D5016] truncate">
                    {task.plant.commonName ?? task.plant.name}
                  </p>
                  {task.plant.status === 'dvale' && (
                    <span className="text-xs px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium shrink-0">
                      I dvale
                    </span>
                  )}
                </div>
                {task.plant.geminiPlan?.fertilizingRecommendedType && (
                  <p className="text-xs text-[#8FA882] mt-0.5">
                    {task.plant.geminiPlan.fertilizingRecommendedType}
                    {task.plant.geminiPlan.fertilizingDosageNote
                      ? ` · ${task.plant.geminiPlan.fertilizingDosageNote}`
                      : ''}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Other plants in pot not due today */}
        {otherPotPlants.length > 0 && (
          <div className="px-3 py-2 border-t border-[#F0F4EC]">
            <p className="text-xs text-[#8FA882] italic">
              Også i potten:{' '}
              {otherPotPlants.map((p) => p.commonName ?? p.name).join(', ')}
            </p>
          </div>
        )}

        {/* AI result */}
        {aiOpen && (
          <div className="px-3 py-2.5 border-t border-[#D4E0CC] bg-[#F8FBF5]">
            {aiLoading ? (
              <div className="flex items-center gap-2 text-xs text-[#8FA882]">
                <Loader2 size={12} className="animate-spin" />
                Henter AI-råd for denne potten…
              </div>
            ) : aiError ? (
              <p className="text-xs text-red-500">{aiError}</p>
            ) : aiResult ? (
              <div className="space-y-1.5">
                {aiResult.fertilizerToUse && (
                  <p className="text-xs font-semibold text-[#2D5016]">
                    {aiResult.fertilizerToUse}
                    {aiResult.dose ? ` · ${aiResult.dose}` : ''}
                  </p>
                )}
                <p className="text-xs text-[#8FA882] leading-relaxed">{aiResult.recommendation}</p>
                {aiResult.warnings?.map((w, i) => (
                  <p key={i} className="text-xs text-amber-600">⚠ {w}</p>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {/* Actions */}
        <div className="px-3 py-2 border-t border-[#D4E0CC] flex items-center justify-between gap-2">
          <button
            onClick={() => setSnoozeOpen(true)}
            className="flex items-center gap-1 text-xs text-[#8FA882] hover:text-[#2D5016] transition-colors py-1"
          >
            <BellMinus size={13} />
            Utsett alle
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={handleAiAdvice}
              className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-[#D4E0CC] text-[#7BAE4F] hover:bg-[#F0F4EC] transition-colors"
            >
              <Sparkles size={12} />
              AI-råd
              {aiResult && (
                aiOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />
              )}
            </button>
            <button
              onClick={() => setCheckInOpen(true)}
              className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-[#2D5016] text-white hover:bg-[#2D5016]/80 active:scale-95 transition-all select-none"
            >
              <Check size={12} />
              Gjødsle alle
            </button>
          </div>
        </div>
      </div>

      <CheckInDialog
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        taskType="gjødsling"
        fertilizers={fertilizers}
        recommendedFertilizerType={aiResult?.fertilizerToUse ?? firstTask.plant.geminiPlan?.fertilizingRecommendedType}
        onConfirm={(note, fertilizerUsed, date, alsoWater) => completeAll(note, fertilizerUsed, date, alsoWater)}
      />

      <SnoozeDialog
        open={snoozeOpen}
        onClose={() => setSnoozeOpen(false)}
        snoozeDefaultDays={snoozeDefaultDays}
        onConfirm={(days, note) => tasks.forEach((t) => onSnooze(t.id, days, note))}
      />
    </>
  );
}
