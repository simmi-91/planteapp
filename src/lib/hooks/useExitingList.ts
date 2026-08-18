'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export type ExitPhase = 'dimmed' | 'collapsing';

// How long a completed item stays visible (dimmed) before it starts collapsing.
export const EXIT_DIM_MS = 650;
// How long the collapse (squeeze) transition itself takes.
export const EXIT_COLLAPSE_MS = 380;

/**
 * Keeps items that just disappeared from `items` rendered a bit longer so a
 * dim → squeeze-collapse exit animation can play, instead of the row vanishing
 * instantly. Exiting items are kept in their original position (not appended
 * at the end) — otherwise React re-parents the DOM node to wherever it ends
 * up in the array, which looks like the card jumping/animating somewhere else.
 */
export function useExitingList<T extends { id: string }>(
  items: T[]
): (T & { _exitPhase?: ExitPhase })[] {
  const [exiting, setExiting] = useState<Map<string, { task: T; phase: ExitPhase }>>(new Map());
  const [order, setOrder] = useState<string[]>(() => items.map((t) => t.id));
  const prevMapRef = useRef<Map<string, T>>(new Map(items.map((t) => [t.id, t])));
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const currentIds = new Set(items.map((t) => t.id));
    const prevMap = prevMapRef.current;

    const newlyRemoved: [string, T][] = [];
    for (const [id, task] of prevMap) {
      if (!currentIds.has(id)) newlyRemoved.push([id, task]);
    }

    if (newlyRemoved.length > 0) {
      setExiting((cur) => {
        const next = new Map(cur);
        for (const [id, task] of newlyRemoved) {
          if (next.has(id)) continue;
          next.set(id, { task, phase: 'dimmed' });

          const dimTimer = setTimeout(() => {
            setExiting((c2) => {
              if (!c2.has(id)) return c2;
              const n2 = new Map(c2);
              n2.set(id, { task, phase: 'collapsing' });
              return n2;
            });
            const collapseTimer = setTimeout(() => {
              setExiting((c3) => {
                if (!c3.has(id)) return c3;
                const n3 = new Map(c3);
                n3.delete(id);
                return n3;
              });
              setOrder((o) => o.filter((x) => x !== id));
            }, EXIT_COLLAPSE_MS);
            timers.current.add(collapseTimer);
          }, EXIT_DIM_MS);
          timers.current.add(dimTimer);
        }
        return next;
      });
    }

    // If an exiting item reappears (e.g. "angre fullføring"), cancel its exit.
    setExiting((cur) => {
      if (cur.size === 0) return cur;
      let changed = false;
      const next = new Map(cur);
      for (const id of next.keys()) {
        if (currentIds.has(id)) {
          next.delete(id);
          changed = true;
        }
      }
      return changed ? next : cur;
    });

    // Keep known ids in their existing slot; append genuinely new ids at the end.
    setOrder((prevOrder) => {
      const known = new Set(prevOrder);
      const additions = items.map((t) => t.id).filter((id) => !known.has(id));
      if (additions.length === 0) return prevOrder;
      return [...prevOrder, ...additions];
    });

    prevMapRef.current = new Map(items.map((t) => [t.id, t]));
  }, [items]);

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const itemsMap = useMemo(() => new Map(items.map((t) => [t.id, t])), [items]);

  return useMemo(() => {
    return order.flatMap((id) => {
      const real = itemsMap.get(id);
      if (real) return [real];
      const ex = exiting.get(id);
      if (ex) return [{ ...ex.task, _exitPhase: ex.phase }];
      return [];
    });
  }, [order, itemsMap, exiting]);
}
