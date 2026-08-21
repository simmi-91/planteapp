'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export type ExitPhase = 'dimmed' | 'collapsing';

// How long a completed item stays visible (dimmed) before it starts collapsing.
export const EXIT_DIM_MS = 650;
// How long the collapse (squeeze) transition itself takes.
export const EXIT_COLLAPSE_MS = 380;

function sameIds(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

/**
 * Keeps items that just disappeared from `items` rendered a bit longer so a
 * dim → squeeze-collapse exit animation can play, instead of the row vanishing
 * instantly. Exiting items are kept in their original position (not appended
 * at the end) — otherwise React re-parents the DOM node to wherever it ends
 * up in the array, which looks like the card jumping/animating somewhere else.
 *
 * Removal detection happens synchronously during render, via React's
 * "adjusting state when a prop changes" pattern (comparing against a
 * previous value held in state, not a ref — see
 * https://react.dev/reference/react/useState#storing-information-from-previous-renders).
 * Doing this in an effect instead would mean a just-removed item is briefly
 * absent from BOTH the live list and the ghost map for one render, so React
 * unmounts the row and remounts it as a ghost — wiping any of its local
 * component state (e.g. a "just completed" flag a caller relies on).
 *
 * Comparison is by id membership, not array identity — callers typically
 * rebuild `items` inline on every render, so an identity check would treat
 * every render as a change and loop.
 */
export function useExitingList<T extends { id: string }>(
  items: T[]
): (T & { _exitPhase?: ExitPhase })[] {
  const [exiting, setExiting] = useState<Map<string, { task: T; phase: ExitPhase }>>(new Map());
  const [order, setOrder] = useState<string[]>(() => items.map((t) => t.id));
  const [prevItemsById, setPrevItemsById] = useState<Map<string, T>>(
    () => new Map(items.map((t) => [t.id, t]))
  );
  const dimTimerScheduled = useRef<Set<string>>(new Set());
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const currentIds = useMemo(() => new Set(items.map((t) => t.id)), [items]);

  // Synchronous reconciliation during render — see doc comment above.
  if (!sameIds(currentIds, new Set(prevItemsById.keys()))) {
    const newlyRemoved = [...prevItemsById.values()].filter(
      (t) => !currentIds.has(t.id) && !exiting.has(t.id)
    );
    const reappeared = [...exiting.keys()].filter((id) => currentIds.has(id));

    if (newlyRemoved.length > 0 || reappeared.length > 0) {
      const next = new Map(exiting);
      for (const t of newlyRemoved) next.set(t.id, { task: t, phase: 'dimmed' });
      for (const id of reappeared) next.delete(id);
      setExiting(next);
    }

    setOrder((prevOrder) => {
      const known = new Set(prevOrder);
      const additions = items.map((t) => t.id).filter((id) => !known.has(id));
      if (additions.length === 0) return prevOrder;
      return [...prevOrder, ...additions];
    });

    setPrevItemsById(new Map(items.map((t) => [t.id, t])));
  }

  // Schedule the dimmed -> collapsing -> removed timers for any newly-added
  // ghost, and forget about ghosts that were cancelled (reappeared). This is
  // real side-effecting work (setTimeout), so it belongs in an effect — only
  // the ghost's initial appearance needs to be synchronous (done above).
  useEffect(() => {
    for (const id of [...dimTimerScheduled.current]) {
      if (!exiting.has(id)) dimTimerScheduled.current.delete(id);
    }

    for (const [id, entry] of exiting) {
      if (entry.phase !== 'dimmed' || dimTimerScheduled.current.has(id)) continue;
      dimTimerScheduled.current.add(id);

      const dimTimer = setTimeout(() => {
        setExiting((cur) => {
          const e = cur.get(id);
          if (!e || e.phase !== 'dimmed') return cur;
          const next = new Map(cur);
          next.set(id, { ...e, phase: 'collapsing' });
          return next;
        });
        const collapseTimer = setTimeout(() => {
          dimTimerScheduled.current.delete(id);
          setExiting((cur) => {
            if (!cur.has(id)) return cur;
            const next = new Map(cur);
            next.delete(id);
            return next;
          });
          setOrder((o) => o.filter((x) => x !== id));
        }, EXIT_COLLAPSE_MS);
        timers.current.add(collapseTimer);
      }, EXIT_DIM_MS);
      timers.current.add(dimTimer);
    }
  }, [exiting]);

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
