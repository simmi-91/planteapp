import { useRef, useCallback } from 'react';

interface LongPressOptions {
  onShortPress: () => void;
  onLongPress: () => void;
  delay?: number;
}

export function useLongPress({ onShortPress, onLongPress, delay = 500 }: LongPressOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggered = useRef(false);

  const startTimer = useCallback(() => {
    triggered.current = false;
    timerRef.current = setTimeout(() => {
      triggered.current = true;
      // The mouse button is still physically down at this point (mouseup
      // hasn't fired yet — that's what would normally cancel the timer).
      // onLongPress() typically opens a dialog right under the pointer's
      // original position; the trailing mouseup for THIS SAME press then
      // lands outside the newly-opened dialog and gets misread by its
      // dismissable-layer as an outside click, closing it instantly unless
      // the mouse is dragged onto the dialog first. Swallow that one
      // trailing event before any dialog gets a chance to see it.
      const swallow = (e: Event) => e.stopImmediatePropagation();
      document.addEventListener('mouseup', swallow, { capture: true, once: true });
      document.addEventListener('pointerup', swallow, { capture: true, once: true });
      document.addEventListener('click', swallow, { capture: true, once: true });
      onLongPress();
    }, delay);
  }, [onLongPress, delay]);

  const cancelTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleClick = useCallback(() => {
    if (triggered.current) {
      triggered.current = false;
      return;
    }
    onShortPress();
  }, [onShortPress]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    startTimer();
  }, [startTimer]);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    cancelTimer();
    if (!triggered.current) {
      onShortPress();
    }
    triggered.current = false;
  }, [cancelTimer, onShortPress]);

  return {
    onMouseDown: startTimer,
    onMouseUp: cancelTimer,
    onMouseLeave: cancelTimer,
    onClick: handleClick,
    onTouchStart: handleTouchStart,
    onTouchMove: cancelTimer,
    onTouchEnd: handleTouchEnd,
  };
}
