import type { TaskType } from '../db/schema';

// Maler for milepæler. Se docs/design-hendelser-og-logg.md («Milepæler kan endre planten»).
// Justeringene gjelder fra hendelsens dato og lagres i temp_adjustments med eventId.

export type Adjustment = { taskType: TaskType; factor: number; days: number; reason: string };

export const MILESTONE_ADJUSTMENTS: Record<string, Adjustment[]> = {
  ompottet: [{ taskType: 'gjødsling', factor: 0, days: 42, reason: 'ompottet' }],
  // Færre blader fordamper mindre vann til nye skudd kommer
  'kraftig-beskåret': [{ taskType: 'vanning', factor: 1.5, days: 28, reason: 'kraftig beskåret' }],
  // Røttene må etablere seg
  'plantet-ut': [{ taskType: 'vanning', factor: 0.7, days: 14, reason: 'plantet ut' }],
};

export const MILESTONE_TYPES = [
  'ompottet',
  'flyttet',
  'tatt-inn',
  'plantet-ut',
  'kraftig-beskåret',
  'sådd',
  'kjøpt',
  'høstet',
  'diagnostisert',
  'friskmeldt',
  'delt',
  'stikling-tatt',
] as const;

/** Felt på planten en milepæl kan endre. Lagres som { felt: { from, to } } i events.changes. */
export const PLANT_FIELDS = ['zoneId', 'potId', 'potDiameterCm', 'potMaterial', 'hasDrainage', 'soil', 'inGround'] as const;
export type PlantField = (typeof PLANT_FIELDS)[number];

export const POT_MATERIALS = ['plast', 'terrakotta', 'keramikk', 'tre', 'stoff', 'metall', 'glass', 'annet'] as const;
