import type { ReactNode } from 'react';
import { useHandedness } from './lib/hooks';

/**
 * Rad der `actions` havner på tommelsiden (høyre for høyrehendte, venstre for venstrehendte).
 * Brukes for oppgaverader så avkrysningen alltid er nær tommelen.
 */
export function HandedRow({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  const left = useHandedness() === 'left';
  return (
    <div className={`flex items-center gap-3 ${left ? 'flex-row-reverse' : ''}`}>
      <div className={`min-w-0 flex-1 ${left ? 'text-right' : ''}`}>{children}</div>
      <div className={`flex shrink-0 items-center gap-1 ${left ? 'flex-row-reverse' : ''}`}>{actions}</div>
    </div>
  );
}
