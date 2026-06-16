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
