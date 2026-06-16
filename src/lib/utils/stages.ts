import { GrowthStage, GROWTH_STAGES } from '@/lib/types';

export function stageLabel(stage: GrowthStage): string {
  return GROWTH_STAGES.find((s) => s.value === stage)?.label ?? stage;
}

export function nextStage(stage: GrowthStage): GrowthStage | null {
  const idx = GROWTH_STAGES.findIndex((s) => s.value === stage);
  if (idx === -1 || idx === GROWTH_STAGES.length - 1) return null;
  return GROWTH_STAGES[idx + 1].value;
}
