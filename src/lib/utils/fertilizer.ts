import { Fertilizer } from '@/lib/types';

/** Matches a plan's `fertilizingRecommendedType` (free text) to a Fertilizer by name. */
export function findRecommendedFertilizer(
  fertilizers: Fertilizer[] | undefined,
  recommendedType: string | undefined
): Fertilizer | undefined {
  if (!recommendedType) return undefined;
  return fertilizers?.find(
    (f) => f.name.trim().toLowerCase() === recommendedType.trim().toLowerCase()
  );
}
