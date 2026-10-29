import { and, count, eq, isNull, or } from 'drizzle-orm';
import { db } from '../db/client';
import { plants, pots, userSettings } from '../db/schema';
import { addDays, AWAY_TYPES, awayNow, dueTasks, type Away } from './due';

// Ferie: hjemmet borte (fra/til i innstillingene), og antall planter på ferie (plante eller potte)

export type VacationInfo = {
  /** Satt mens hjemmet er borte */
  away: Away | null;
  /** Satt de første dagene etter hjemkomst, med antall oppgaver som ventet */
  welcomeBack: { until: string; count: number } | null;
  /** Planter med ferie på planten eller potta */
  vacationPlants: number;
};

const WELCOME_DAYS = 3;

export async function vacationInfo(userId: string, today: string): Promise<VacationInfo> {
  const [[settings], [vac]] = await Promise.all([
    db.select({ awayFrom: userSettings.awayFrom, awayUntil: userSettings.awayUntil }).from(userSettings).where(eq(userSettings.userId, userId)),
    db
      .select({ n: count() })
      .from(plants)
      .leftJoin(pots, eq(pots.id, plants.potId))
      .where(and(eq(plants.userId, userId), isNull(plants.archivedAt), or(eq(plants.onVacation, true), eq(pots.onVacation, true)))),
  ]);
  let welcomeBack: VacationInfo['welcomeBack'] = null;
  if (settings?.awayUntil && settings.awayUntil < today && today <= addDays(settings.awayUntil, WELCOME_DAYS)) {
    const waiting = (await dueTasks(userId, today, today)).filter((t) => AWAY_TYPES.includes(t.taskType));
    if (waiting.length) welcomeBack = { until: settings.awayUntil, count: waiting.length };
  }
  return { away: awayNow(settings, today), welcomeBack, vacationPlants: vac?.n ?? 0 };
}
