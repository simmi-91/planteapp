import { ChevronDown, ChevronLeft, ChevronUp, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { BottomSheet } from '../../components';
import { ApiError } from '../../lib/api';
import { useHandedness } from '../../lib/hooks';
import { errorBody } from '../../lib/inventory';

export const field = 'mt-1 block w-full rounded-2xl bg-bg px-3 py-2.5 text-base';

/** Tilbake til Innstillinger, tittel, og «+»-knapp under på tommelsiden (så tittelen ikke brytes) */
export function SubPageHeader({ title, addLabel, onAdd }: { title: string; addLabel: string; onAdd: () => void }) {
  const left = useHandedness() === 'left';
  return (
    <div className="space-y-2">
      <Link to="/innstillinger" className="-ml-1 inline-flex min-h-9 items-center gap-1 text-sm text-subtle">
        <ChevronLeft size={18} aria-hidden /> Innstillinger
      </Link>
      <h1 className="text-3xl font-bold">{title}</h1>
      <div className={`flex ${left ? 'justify-start' : 'justify-end'}`}>
        <button
          onClick={onAdd}
          className="flex min-h-11 items-center gap-1 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <Plus size={18} aria-hidden /> {addLabel}
        </button>
      </div>
    </div>
  );
}

export function LoadState({ query, empty }: { query: { isPending: boolean; isError: boolean; refetch: () => void }; empty?: string }) {
  if (query.isPending) {
    return (
      <div className="space-y-4" aria-busy>
        <div className="h-32 animate-pulse rounded-3xl bg-surface" />
        <div className="h-24 animate-pulse rounded-3xl bg-surface" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="rounded-3xl bg-alert-bg p-4 text-alert">
        <p>Klarte ikke å hente data.</p>
        <button onClick={() => query.refetch()} className="mt-2 rounded-full bg-surface px-4 py-2 text-sm">
          Prøv igjen
        </button>
      </div>
    );
  }
  return empty ? <p className="rounded-3xl bg-surface p-6 text-center text-subtle">{empty}</p> : null;
}

/** Opp/ned-knapper for rekkefølge */
export function MoveButtons({ label, onMove, first, last }: { label: string; onMove: (dir: -1 | 1) => void; first: boolean; last: boolean }) {
  const btn = 'flex size-10 items-center justify-center rounded-full text-subtle disabled:opacity-25';
  // Egen boks så HandedRow ikke speiler rekkefølgen: opp står alltid før ned
  return (
    <span className="flex">
      <button onClick={() => onMove(-1)} disabled={first} aria-label={`Flytt ${label} opp`} className={btn}>
        <ChevronUp size={20} aria-hidden />
      </button>
      <button onClick={() => onMove(1)} disabled={last} aria-label={`Flytt ${label} ned`} className={btn}>
        <ChevronDown size={20} aria-hidden />
      </button>
    </span>
  );
}

export function TextField({ label, value, onChange, required, placeholder, hint }: { label: string; value: string; onChange: (v: string) => void; required?: boolean; placeholder?: string; hint?: string }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input value={value} onChange={(e) => onChange(e.target.value)} required={required} placeholder={placeholder} className={field} />
      {hint && <span className="mt-1 block text-xs font-normal text-subtle">{hint}</span>}
    </label>
  );
}

export function NumberField({ label, value, onChange, decimals, unit }: { label: string; value: string; onChange: (v: string) => void; decimals?: boolean; unit?: string }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <span className="relative block">
        <input
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          pattern={decimals ? '-?[0-9]*[.,]?[0-9]*' : '[0-9]*'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${field} ${unit ? 'pr-12' : ''}`}
        />
        {unit && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm font-normal text-subtle">{unit}</span>}
      </span>
    </label>
  );
}

export function TextArea({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      {hint && <span className="block text-xs font-normal text-subtle">{hint}</span>}
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} className={`${field} resize-y`} />
    </label>
  );
}

/** Nedtrekk der tom verdi betyr «ikke satt» */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
  emptyLabel = 'Ikke satt',
  required,
}: {
  label: string;
  value: T | null;
  options: readonly T[] | readonly { value: T; label: string }[];
  onChange: (v: T | null) => void;
  hint?: string;
  emptyLabel?: string;
  required?: boolean;
}) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: capitalize(o) } : o));
  return (
    <label className="block text-sm font-medium">
      {label}
      <select value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as T | null)} className={field}>
        {!required && <option value="">{emptyLabel}</option>}
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <span className="mt-1 block text-xs font-normal text-subtle">{hint}</span>}
    </label>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Av/på-bryter. Teksten venstrestilt, bryteren på tommelsiden. */
export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const left = useHandedness() === 'left';
  return (
    <label className={`flex cursor-pointer items-center gap-3 py-1 ${left ? 'flex-row-reverse' : ''}`}>
      <span className="min-w-0 flex-1 text-sm font-medium">
        {label}
        {hint && <span className="block text-xs font-normal text-subtle">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="relative h-7 w-12 shrink-0 rounded-full bg-muted transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-surface after:transition-transform peer-checked:after:translate-x-5"
      />
    </label>
  );
}

/** Ja/nei/ikke satt */
export function TriState({ label, value, onChange }: { label: string; value: boolean | null; onChange: (v: boolean | null) => void }) {
  const opts = [
    { v: null, l: 'Vet ikke' },
    { v: true, l: 'Ja' },
    { v: false, l: 'Nei' },
  ];
  return (
    <div className="text-sm font-medium">
      {label}
      <div className="mt-1 flex rounded-full bg-bg p-1" role="radiogroup" aria-label={label}>
        {opts.map((o) => (
          <button
            key={o.l}
            type="button"
            role="radio"
            aria-checked={value === o.v}
            onClick={() => onChange(o.v)}
            className={`min-h-9 flex-1 rounded-full text-sm ${value === o.v ? 'bg-primary text-on-primary' : ''}`}
          >
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Bunnark med skjema. Innholdet ruller; knappene ligger fast nederst, Lagre på tommelsiden.
 * `confirm` erstatter skjemaet med en bekreftelse (f.eks. før sletting).
 */
export function FormSheet({
  title,
  onClose,
  onSubmit,
  onDelete,
  saving,
  error,
  confirm,
  children,
}: {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  onDelete?: () => void;
  saving: boolean;
  error: string | null;
  confirm?: ReactNode;
  children: ReactNode;
}) {
  const left = useHandedness() === 'left';
  return (
    <BottomSheet title={title} onClose={onClose}>
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {confirm ?? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <div className="-mx-4 max-h-[62dvh] space-y-3 overflow-y-auto px-4 pb-2">{children}</div>
          {error && (
            <p role="alert" className="mt-2 rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
              {error}
            </p>
          )}
          <div className={`mt-4 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
            {onDelete && (
              <button type="button" onClick={onDelete} disabled={saving} className="min-h-12 flex-1 rounded-full bg-alert-bg font-medium text-alert">
                Slett
              </button>
            )}
            <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
              Avbryt
            </button>
            <button type="submit" disabled={saving} className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-60">
              {saving ? 'Lagrer …' : 'Lagre'}
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}

/** Bekreftelse i bunnarket: melding og to knapper, hovedvalget på tommelsiden */
export function Confirm({
  message,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const left = useHandedness() === 'left';
  return (
    <div>
      <div className="space-y-2 text-sm">{message}</div>
      <div className={`mt-5 flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
        <button onClick={onCancel} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
          Tilbake
        </button>
        <button
          onClick={onConfirm}
          disabled={busy}
          className={`min-h-12 flex-[2] rounded-full font-semibold disabled:opacity-60 ${danger ? 'bg-alert text-alert-bg' : 'bg-primary text-on-primary'}`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Step = { message: ReactNode; label: string; danger?: boolean; action: () => Promise<void> };

/**
 * Sletting med bekreftelse. `ask` viser første spørsmål. Svarer API-et 409 (i bruk),
 * lager `on409` neste steg ut fra svaret (f.eks. «Slett likevel» eller «Sett inaktiv»).
 */
export function useConfirmDelete(onDone: () => void) {
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError('Klarte ikke å fullføre. Prøv igjen.');
    } finally {
      setBusy(false);
    }
  }

  function ask(opts: {
    message: ReactNode;
    label?: string;
    danger?: boolean;
    remove: () => Promise<unknown>;
    on409?: (body: Record<string, unknown>) => Step;
  }) {
    setError(null);
    setStep({
      message: opts.message,
      label: opts.label ?? 'Slett',
      danger: opts.danger ?? true,
      action: async () => {
        try {
          await opts.remove();
          onDone();
        } catch (err) {
          const body = errorBody(err);
          if (err instanceof ApiError && err.status === 409 && body && opts.on409) setStep(opts.on409(body));
          else setError('Klarte ikke å slette. Prøv igjen.');
        }
      },
    });
  }

  const node = step ? (
    <>
      <Confirm
        message={step.message}
        confirmLabel={step.label}
        danger={step.danger}
        busy={busy}
        onCancel={() => setStep(null)}
        onConfirm={() => run(step.action)}
      />
      {error && (
        <p role="alert" className="mt-3 rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
          {error}
        </p>
      )}
    </>
  ) : undefined;
  return { ask, node };
}
