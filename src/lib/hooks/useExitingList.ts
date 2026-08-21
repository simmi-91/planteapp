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
 * instantly.
 *
 * Live items are always rendered in `items`' own (fresh, caller-sorted) order
 * — this hook does not keep its own separate ordering for them. Only ghosts
 * (items mid-exit) need explicit positioning: each is reinserted next to its
 * last-known still-present neighbor, so it doesn't jump elsewhere while
 * animating out. Earlier versions appended every id new to this hook — including
 * ones simply revealed by a filter change, like toggling "show completed" —
 * to the end of a persistent order array, which fragmented location groups
 * (the same room's header would appear twice: once for its normal tasks,
 * once more wherever the newly-revealed completed ones landed).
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
        }, EXIT_COLLAPSE_MS);
        timers.current.add(collapseTimer);
      }, EXIT_DIM_MS);
      timers.current.add(dimTimer);
    }
  }, [exiting]);

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  return useMemo(() => {
    const result: (T & { _exitPhase?: ExitPhase })[] = items.map((t) => ({ ...t }));
    if (exiting.size === 0) return result;

    const liveIds = new Set(items.map((t) => t.id));
    const lastKnownOrder = [...prevItemsById.keys()];

    for (const [id, ex] of exiting) {
      const ghost = { ...ex.task, _exitPhase: ex.phase };
      const oldIdx = lastKnownOrder.indexOf(id);

      let insertAt = result.length;
      let predecessorId: string | null = null;
      for (let i = oldIdx - 1; i >= 0; i--) {
        if (liveIds.has(lastKnownOrder[i])) { predecessorId = lastKnownOrder[i]; break; }
      }
      if (predecessorId) {
        insertAt = result.findIndex((r) => r.id === predecessorId) + 1;
      } else {
        let successorId: string | null = null;
        for (let i = oldIdx + 1; i < lastKnownOrder.length; i++) {
          if (liveIds.has(lastKnownOrder[i])) { successorId = lastKnownOrder[i]; break; }
        }
        insertAt = successorId ? result.findIndex((r) => r.id === successorId) : 0;
      }
      result.splice(insertAt, 0, ghost);
    }
    return result;
  }, [items, exiting, prevItemsById]);
}
