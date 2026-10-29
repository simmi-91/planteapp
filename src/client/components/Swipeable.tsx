import { AlarmClock, Check } from 'lucide-react';
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useHandedness } from '../lib/hooks';

/**
 * Rad som kan sveipes: mot tommelsiden = fullfør, bort fra tommelsiden = utsett (bare hvis `onSnooze` finnes).
 * Retningen avgjøres etter de første ~10 px, så vertikal scroll går upåvirket (`touch-action: pan-y`).
 */
export function Swipeable({
  children,
  onComplete,
  onSnooze,
  disabled,
}: {
  children: ReactNode;
  onComplete: () => void;
  onSnooze?: () => void;
  disabled?: boolean;
}) {
  const left = useHandedness() === 'left';
  // +1 = høyre. Fullfør ligger mot tommelsiden.
  const completeDir = left ? -1 : 1;
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const st = useRef({ x: 0, y: 0, mode: 'idle' as 'idle' | 'pending' | 'swipe' | 'scroll', width: 300, swiped: false });

  const threshold = () => Math.min(90, st.current.width * 0.35);
  const allowed = (v: number) => (Math.sign(v) === completeDir || onSnooze ? v : 0);
  const reset = () => {
    st.current.mode = 'idle';
    setDragging(false);
    setDx(0);
  };

  function down(e: PointerEvent) {
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    st.current = { x: e.clientX, y: e.clientY, mode: 'pending', width: box.current?.offsetWidth ?? 300, swiped: false };
  }
  function move(e: PointerEvent) {
    const s = st.current;
    if (s.mode === 'idle' || s.mode === 'scroll') return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (s.mode === 'pending') {
      if (Math.max(Math.abs(mx), Math.abs(my)) < 10) return;
      if (Math.abs(my) >= Math.abs(mx)) {
        s.mode = 'scroll';
        return;
      }
      s.mode = 'swipe';
      s.swiped = true;
      setDragging(true);
      box.current?.setPointerCapture(e.pointerId);
    }
    setDx(Math.max(-s.width, Math.min(s.width, allowed(mx))));
  }
  function up() {
    const s = st.current;
    if (s.mode === 'swipe') {
      if (Math.abs(dx) >= threshold()) {
        navigator.vibrate?.(15);
        if (Math.sign(dx) === completeDir) onComplete();
        else onSnooze?.();
      }
      reset();
    } else s.mode = 'idle';
  }
  function cancel() {
    if (st.current.mode === 'swipe') reset();
    else st.current.mode = 'idle';
  }

  const hit = Math.abs(dx) >= threshold();
  const toComplete = Math.sign(dx) === completeDir;

  return (
    <div
      ref={box}
      className="relative touch-pan-y overflow-hidden rounded-2xl select-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      // Klikket etter et sveip skal ikke også trykke på knapper i raden
      onClickCapture={(e) => {
        if (st.current.swiped) {
          e.stopPropagation();
          e.preventDefault();
          st.current.swiped = false;
        }
      }}
    >
      {dx !== 0 && (
        <div
          aria-hidden
          className={`absolute inset-0 flex items-center px-4 ${toComplete ? 'bg-primary text-on-primary' : 'bg-muted text-primary'} ${
            dx > 0 ? 'justify-start' : 'justify-end'
          } ${hit ? 'opacity-100' : 'opacity-70'}`}
        >
          {toComplete ? <Check size={22} /> : <AlarmClock size={22} />}
        </div>
      )}
      <div
        className={`relative bg-surface ${dragging ? '' : 'transition-transform duration-200'}`}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
      >
        {children}
      </div>
    </div>
  );
}
