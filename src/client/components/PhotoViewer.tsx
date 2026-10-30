import { X } from 'lucide-react';
import { useEffect } from 'react';

/** Bildet i full størrelse. Lukkes med Escape, trykk eller lukkeknappen. */
export function PhotoViewer({ photoId, onClose }: { photoId: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/90" role="dialog" aria-modal="true" aria-label="Bilde" onClick={onClose}>
      <img src={`/api/photos/${photoId}/1600`} alt="" className="max-h-full max-w-full object-contain" />
      <button
        onClick={onClose}
        aria-label="Lukk"
        className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 flex size-11 items-center justify-center rounded-full bg-black/60 text-white"
      >
        <X size={22} aria-hidden />
      </button>
    </div>
  );
}
