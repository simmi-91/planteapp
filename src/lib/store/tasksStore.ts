'use client';

import { create } from 'zustand';
import { CareTask, Plant, TaskType } from '@/lib/types';
import { addDays, toISODate, fromISODate } from '@/lib/utils/dates';
import { usePlantsStore } from '@/lib/store/plantsStore';

// vanning/gjødsling/sprøyting repeat on an interval, so completing one should
// queue up the next occurrence. ompotting/hypping/beskjæring/vekk-opp are
// one-off events seeded from a plan's date arrays (or, for vekk-opp, set
// explicitly when a plant goes into dvale) — completing one of those must
// NOT spawn a follow-up via the generic 7-day fallback below.
const RECURRING_TYPES: TaskType[] = ['vanning', 'gjødsling', 'sprøyting'];

function computeNextDueDate(plant: Plant, type: TaskType, fromDate: Date): string {
  const plan = plant.geminiPlan;
  if (!plan) return toISODate(addDays(fromDate, 7));

  const month = fromDate.getMonth() + 1;
  const seasonal = plan.seasonalAdjustments?.find((s) => s.months.includes(month));

  if (type === 'vanning') {
    const interval = seasonal?.wateringIntervalDays ?? plan.wateringIntervalDays;
    return toISODate(addDays(fromDate, interval));
  }
  if (type === 'gjødsling') {
    const interval = seasonal?.fertilizingIntervalDays ?? plan.fertilizingIntervalDays;
    return toISODate(addDays(fromDate, interval));
  }
  if (type === 'sprøyting' && plan.mistingIntervalDays) {
    return toISODate(addDays(fromDate, plan.mistingIntervalDays));
  }
  return toISODate(addDays(fromDate, 7));
}

interface TasksState {
  tasks: CareTask[];
  setTasks: (tasks: CareTask[]) => void;
  addTask: (task: Omit<CareTask, 'id'>) => Promise<void>;
  updateTask: (id: string, updates: Partial<Omit<CareTask, 'id'>>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  deleteTasksForPlant: (plantId: string) => Promise<void>;
  completeTask: (id: string, plant: Plant, note?: string, fertilizerUsed?: string, completedDate?: string) => Promise<void>;
  doNowTask: (plant: Plant, type: TaskType, note?: string, fertilizerUsed?: string, completedDate?: string) => Promise<void>;
  snoozeTask: (id: string, days: number, note?: string) => Promise<void>;
  uncompleteTask: (id: string) => Promise<void>;
  getTasksForDate: (date: string) => CareTask[];
  getUpcomingTasks: (fromDate: string, days?: number) => { date: string; tasks: CareTask[] }[];
  generateTasksForPlant: (plant: Plant) => Promise<void>;
}

export const useTasksStore = create<TasksState>()((set, get) => ({
  tasks: [],

  setTasks: (tasks) => set({ tasks }),

  addTask: async (task) => {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(task),
    });
    if (!res.ok) throw new Error('Kunne ikke legge til oppgave');
    const newTask: CareTask = await res.json();
    set((state) => ({ tasks: [...state.tasks, newTask] }));
  },

  updateTask: async (id, updates) => {
    const res = await fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Kunne ikke oppdatere oppgave');
    const updated: CareTask = await res.json();
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? updated : t)),
    }));
  },

  deleteTask: async (id) => {
    const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('Kunne ikke slette oppgave');
    set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) }));
  },

  deleteTasksForPlant: async (plantId) => {
    const { tasks } = get();
    const toDelete = tasks.filter((t) => t.plantId === plantId && !t.completedAt);
    const results = await Promise.all(
      toDelete.map((t) =>
        fetch(`/api/tasks/${t.id}`, { method: 'DELETE' }).then((res) => ({ id: t.id, ok: res.ok || res.status === 404 }))
      )
    );
    // fetch only rejects on network failure, not on HTTP error responses —
    // without checking res.ok, a task whose DELETE failed server-side (e.g.
    // a write-queue conflict) would still be optimistically dropped from
    // local state below, making the save/regenerate flow that calls this
    // (see rediger/page.tsx) look like it fully cleared out old tasks when
    // it didn't. The stale task then survives in the data file and
    // reappears — sitting there orphaned — on the next full reload, no
    // longer matching whatever plan replaced it.
    const deletedIds = new Set(results.filter((r) => r.ok).map((r) => r.id));
    const failed = results.filter((r) => !r.ok);
    if (failed.length > 0) {
      throw new Error(`Kunne ikke slette ${failed.length} oppgave(r) for planten`);
    }
    set((state) => ({
      tasks: state.tasks.filter((t) => t.plantId !== plantId || !!t.completedAt || !deletedIds.has(t.id)),
    }));
  },

  completeTask: async (id, plant, note, fertilizerUsed, completedDate) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;

    const now = completedDate ? new Date(`${completedDate}T12:00:00`) : new Date();

    // Mark current task completed
    const completedUpdates = { completedAt: now.toISOString(), note, fertilizerUsed };
    await fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(completedUpdates),
    });

    // Only create a "next" task if this plant+type doesn't already have one
    // open. Every completion path (manual tap, doNowTask, the watering can,
    // batch actions) funnels through here, and unconditionally spawning a
    // fresh "next" task on each one is what let duplicates accumulate: e.g.
    // completing an early/ad-hoc task while a later one was already queued
    // left two open tasks for the same plant+type, and the "oldest open
    // wins" display logic then kept showing the older one as still due even
    // though the plant had just been cared for.
    const hasOpenSibling = get().tasks.some(
      (t) => t.id !== id && t.plantId === task.plantId && t.type === task.type && !t.completedAt
    );

    let nextTask: CareTask | null = null;
    if (RECURRING_TYPES.includes(task.type) && !hasOpenSibling) {
      const nextDue = computeNextDueDate(plant, task.type, now);
      const nextTaskBody: Omit<CareTask, 'id'> = {
        plantId: task.plantId,
        type: task.type,
        dueDate: nextDue,
      };
      const nextRes = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextTaskBody),
      });
      nextTask = await nextRes.json();
    }

    set((state) => ({
      tasks: [
        ...state.tasks.map((t) =>
          t.id === id ? { ...t, ...completedUpdates } : t
        ),
        ...(nextTask ? [nextTask] : []),
      ],
    }));

    // Completing the wake-up reminder is the trigger to resume normal care:
    // flip the plant back to aktiv and regenerate its regular tasks from the
    // plan, clearing out anything stale left over from before dormancy.
    if (task.type === 'vekk-opp') {
      await usePlantsStore.getState().updatePlantStatus(plant.id, 'aktiv');
      const wokenPlant =
        usePlantsStore.getState().plants.find((p) => p.id === plant.id) ??
        { ...plant, status: 'aktiv' as const };
      await get().deleteTasksForPlant(plant.id);
      await get().generateTasksForPlant(wokenPlant);
    }
  },

  doNowTask: async (plant, type, note, fertilizerUsed, completedDate) => {
    const existing = get().tasks.find(
      (t) => t.plantId === plant.id && t.type === type && !t.completedAt
    );
    if (existing) {
      await get().completeTask(existing.id, plant, note, fertilizerUsed, completedDate);
    } else {
      const dueDate = completedDate ?? toISODate(new Date());
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plantId: plant.id, type, dueDate }),
      });
      const newTask: CareTask = await res.json();
      set((state) => ({ tasks: [...state.tasks, newTask] }));
      await get().completeTask(newTask.id, plant, note, fertilizerUsed, completedDate);
    }
  },

  uncompleteTask: async (id) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;

    // No date filter here: completeTask now only ever creates a "next" task
    // when no open sibling already exists, so there should be at most one —
    // whatever its due date — and it only exists because of the completion
    // being undone here.
    const nextTask = get().tasks.find(
      (t) =>
        t.id !== id &&
        t.plantId === task.plantId &&
        t.type === task.type &&
        !t.completedAt
    );

    await fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completedAt: null, note: null, fertilizerUsed: null }),
    });

    if (nextTask) {
      await fetch(`/api/tasks/${nextTask.id}`, { method: 'DELETE' });
    }

    set((state) => ({
      tasks: state.tasks
        .filter((t) => t.id !== nextTask?.id)
        .map((t) =>
          t.id === id
            ? { ...t, completedAt: undefined, note: undefined, fertilizerUsed: undefined }
            : t
        ),
    }));
  },

  snoozeTask: async (id, days, note) => {
    const snoozedUntil = toISODate(addDays(new Date(), days));
    await fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snoozedUntil, note }),
    });
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === id ? { ...t, snoozedUntil, note } : t
      ),
    }));
  },

  getTasksForDate: (date) => {
    const { tasks } = get();
    return tasks.filter((t) => {
      if (t.completedAt) return false;
      if (t.snoozedUntil && t.snoozedUntil > date) return false;
      return t.dueDate <= date;
    });
  },

  getUpcomingTasks: (fromDate, days = 7) => {
    const { tasks } = get();
    const result: { date: string; tasks: CareTask[] }[] = [];
    const start = fromISODate(fromDate);

    for (let i = 1; i <= days; i++) {
      const date = toISODate(addDays(start, i));
      const dayTasks = tasks.filter((t) => {
        if (t.completedAt) return false;
        if (t.snoozedUntil && t.snoozedUntil > date) return false;
        const effectiveDate = t.snoozedUntil && t.snoozedUntil > t.dueDate ? t.snoozedUntil : t.dueDate;
        return effectiveDate === date;
      });
      if (dayTasks.length > 0) {
        result.push({ date, tasks: dayTasks });
      }
    }
    return result;
  },

  generateTasksForPlant: async (plant) => {
    const today = toISODate(new Date());
    const newTasks: Omit<CareTask, 'id'>[] = [];

    if (plant.geminiPlan) {
      newTasks.push({ plantId: plant.id, type: 'vanning', dueDate: today });
      newTasks.push({
        plantId: plant.id,
        type: 'gjødsling',
        dueDate: computeNextDueDate(plant, 'gjødsling', new Date()),
      });

      if (plant.geminiPlan.repottingDates) {
        for (const dateStr of plant.geminiPlan.repottingDates) {
          if (dateStr >= today) {
            newTasks.push({ plantId: plant.id, type: 'ompotting', dueDate: dateStr });
          }
        }
      }

      if (plant.geminiPlan.hyppingDates) {
        for (const dateStr of plant.geminiPlan.hyppingDates) {
          if (dateStr >= today) {
            newTasks.push({ plantId: plant.id, type: 'hypping', dueDate: dateStr });
          }
        }
      }

      if (plant.geminiPlan.pruningDates) {
        for (const dateStr of plant.geminiPlan.pruningDates) {
          if (dateStr >= today) {
            newTasks.push({ plantId: plant.id, type: 'beskjæring', dueDate: dateStr });
          }
        }
      }

      if (plant.geminiPlan.mistingIntervalDays) {
        newTasks.push({
          plantId: plant.id,
          type: 'sprøyting',
          dueDate: toISODate(addDays(new Date(), plant.geminiPlan.mistingIntervalDays)),
        });
      }
    } else {
      newTasks.push({ plantId: plant.id, type: 'vanning', dueDate: today });
    }

    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTasks),
    });
    if (!res.ok) throw new Error('Kunne ikke generere oppgaver');
    const created: CareTask[] = await res.json();
    set((state) => ({ tasks: [...state.tasks, ...created] }));
  },
}));
