'use client';

import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { ToastState } from '@/lib/hooks/useToast';

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const isError = toast.type === 'error';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`fixed bottom-24 left-4 right-4 z-50 flex items-start gap-3 rounded-xl px-4 py-3 shadow-lg text-sm max-w-lg mx-auto transition-all ${
        isError
          ? 'bg-red-600 text-white'
          : 'bg-[#2D5016] text-white'
      }`}
    >
      {isError
        ? <AlertCircle size={16} className="mt-0.5 shrink-0" />
        : <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
      }
      <span className="flex-1">{toast.msg}</span>
      <button
        onClick={onDismiss}
        aria-label="Lukk"
        className="shrink-0 opacity-80 hover:opacity-100"
      >
        <X size={16} />
      </button>
    </div>
  );
}
