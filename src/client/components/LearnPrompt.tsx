import { useEffect, useState } from 'react';
import { useHandedness } from '../lib/hooks';
import { sendLearnAnswer, type LearnAnswer } from '../lib/plan';

/** dry: etter vanning minst 2 dager før fristen. moist: etter utsett av vanning. */
export type LearnQuestion = { id: number; kind: 'dry' | 'moist'; scheduleId: string; plantName: string; eventId?: string };

const QUESTIONS = {
  dry: {
    text: 'Var jorden tørr?',
    options: [
      { label: 'Ja', answer: 'tørr' },
      { label: 'Nei', answer: 'ikke-tørr' },
      { label: 'Vet ikke', answer: null },
    ],
  },
  moist: {
    text: 'Er jorden fortsatt fuktig?',
    options: [
      { label: 'Ja', answer: 'fuktig' },
      { label: 'Nei', answer: null },
    ],
  },
} satisfies Record<LearnQuestion['kind'], { text: string; options: { label: string; answer: LearnAnswer | null }[] }>;

const THANKS: Partial<Record<LearnAnswer, string>> = {
  tørr: 'Takk! Vanner litt oftere fremover.',
  fuktig: 'Takk! Vanner litt sjeldnere fremover.',
};

/**
 * Lite spørsmål over toasten. Fullføringen er allerede lagret; svaret sendes som egen oppdatering.
 * Forsvinner av seg selv, så det aldri står i veien.
 */
export function LearnPrompt({
  question,
  onClose,
  onLearned,
}: {
  question: LearnQuestion | null;
  onClose: () => void;
  /** Faktoren før svaret, så angre kan sette den tilbake */
  onLearned?: (scheduleId: string, previous: number) => void;
}) {
  const left = useHandedness() === 'left';
  const [thanks, setThanks] = useState<string | null>(null);

  useEffect(() => {
    setThanks(null);
    if (!question) return;
    const t = setTimeout(onClose, 12_000);
    return () => clearTimeout(t);
  }, [question, onClose]);

  useEffect(() => {
    if (!thanks) return;
    const t = setTimeout(onClose, 1800);
    return () => clearTimeout(t);
  }, [thanks, onClose]);

  if (!question) return null;
  const q = QUESTIONS[question.kind];

  function answer(a: LearnAnswer | null) {
    if (!a || !question) return onClose();
    sendLearnAnswer({ scheduleId: question.scheduleId, eventId: question.eventId, answer: a })
      .then(({ previous }) => {
        onLearned?.(question.scheduleId, previous);
        if (THANKS[a]) setThanks(THANKS[a]);
        else onClose();
      })
      .catch(() => setThanks('Kunne ikke lagre svaret.'));
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 z-20 bottom-[calc(8.25rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-xl px-4">
        <div
          role="dialog"
          aria-label={q.text}
          className={`pointer-events-auto flex items-center gap-3 rounded-3xl bg-surface p-3 shadow-lg ${left ? 'flex-row-reverse' : ''}`}
        >
          <div className="min-w-0 flex-1 pl-1 text-left">
            {thanks ? (
              <p className="text-sm">{thanks}</p>
            ) : (
              <>
                <p className="text-sm font-medium">{q.text}</p>
                <p className="truncate text-xs text-subtle">{question.plantName}</p>
              </>
            )}
          </div>
          {!thanks && (
            <div className={`flex shrink-0 gap-1 ${left ? 'flex-row-reverse' : ''}`}>
              {q.options.map((o) => (
                <button
                  key={o.label}
                  onClick={() => answer(o.answer)}
                  className={`min-h-11 rounded-full px-3 text-sm font-medium ${o.answer ? 'bg-primary text-on-primary' : 'bg-muted'}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
