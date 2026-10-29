import { useEffect, useRef, type ReactNode } from 'react';
import { useHandedness } from './lib/hooks';

/**
 * Rad der `actions` havner på tommelsiden (høyre for høyrehendte, venstre for venstrehendte).
 * Brukes for oppgaverader så avkrysningen alltid er nær tommelen. Teksten er venstrestilt uansett.
 */
export function HandedRow({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  const left = useHandedness() === 'left';
  return (
    <div className={`flex items-center gap-3 ${left ? 'flex-row-reverse' : ''}`}>
      <div className="min-w-0 flex-1">{children}</div>
      <div className={`flex shrink-0 items-center gap-1 ${left ? 'flex-row-reverse' : ''}`}>{actions}</div>
    </div>
  );
}

export type ToastData = { id: number; message: string; onUndo?: () => void };

/** Melding nederst, rett over bunnmenyen. Forsvinner etter 6 sekunder. «Angre» ligger på tommelsiden. */
export function Toast({ toast, onClose }: { toast: ToastData | null; onClose: () => void }) {
  const left = useHandedness() === 'left';
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-20 bottom-[calc(4.75rem+env(safe-area-inset-bottom))]"
    >
      {toast && (
        <div className="mx-auto max-w-xl px-4">
          <div
            className={`pointer-events-auto flex items-center gap-3 rounded-full bg-primary py-2 text-on-primary shadow-lg ${left ? 'flex-row-reverse pr-5 pl-2' : 'pr-2 pl-5'}`}
          >
            <span className="min-w-0 flex-1 truncate text-sm">{toast.message}</span>
            {toast.onUndo && (
              <button
                onClick={() => {
                  toast.onUndo?.();
                  onClose();
                }}
                className="min-h-11 shrink-0 rounded-full bg-on-primary px-4 text-sm font-semibold text-primary"
              >
                Angre
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Bunnark med bakteppe. Lukkes med Escape eller trykk utenfor. */
export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  // Ignorer trykk på bakteppet rett etter åpning (slipp av langt trykk skal ikke lukke arket)
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-30" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="absolute inset-0 bg-black/40"
        onClick={() => performance.now() - openedAt.current > 400 && onClose()}
        aria-hidden
      />
      <div className="absolute inset-x-0 bottom-0 mx-auto max-h-[90dvh] max-w-xl overflow-y-auto overscroll-contain rounded-t-3xl bg-surface px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted" aria-hidden />
        {children}
      </div>
    </div>
  );
}
