import { useRef, type PointerEvent } from 'react';

/** Kort trykk = `onShort`, hold inne ~450 ms = `onLong`. Virker med finger og mus; avbrytes hvis man drar (scroll). */
export function useLongPress(onShort: () => void, onLong: () => void, ms = 450) {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const origin = useRef({ x: 0, y: 0 });
  const clear = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  };

  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      fired.current = false;
      origin.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => {
        fired.current = true;
        timer.current = undefined;
        navigator.vibrate?.(15);
        onLong();
      }, ms);
    },
    onPointerMove: (e: PointerEvent) => {
      if (timer.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 10) clear();
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onClick: () => {
      // Klikket som følger etter et langt trykk skal ikke også fullføre
      if (fired.current) fired.current = false;
      else onShort();
    },
    // Høyreklikk / menytast åpner også arket; hindrer systemmenyen ved langt trykk på mobil
    onContextMenu: (e: { preventDefault: () => void }) => {
      e.preventDefault();
      if (fired.current) return;
      clear();
      fired.current = true;
      onLong();
    },
  };
}
