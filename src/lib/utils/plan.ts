import { AnnualPlanEntry } from '@/lib/types';
import { toISODate } from '@/lib/utils/dates';

const WAKE_KEYWORDS = ['vekk', 'våkn', 'oppvåkn'];

/**
 * Best-effort guess at when a dormant plant should be woken up again, based
 * on the free-text annualPlan Gemini generated for it. Looks for an entry
 * whose action mentions waking up and returns the 1st of that month (next
 * occurrence from fromDate). Just a starting point for the wake-up dialog —
 * the user confirms or edits the date before it's saved.
 */
export function suggestWakeUpDate(
  annualPlan: AnnualPlanEntry[] | undefined,
  fromDate: Date
): string | undefined {
  if (!annualPlan) return undefined;
  const entry = annualPlan.find((e) =>
    WAKE_KEYWORDS.some((kw) => e.action.toLowerCase().includes(kw))
  );
  if (!entry) return undefined;

  const year = fromDate.getFullYear();
  const currentMonth = fromDate.getMonth() + 1;
  const targetYear = entry.month >= currentMonth ? year : year + 1;
  return toISODate(new Date(targetYear, entry.month - 1, 1));
}
