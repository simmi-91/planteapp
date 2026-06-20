'use client';

import { create } from 'zustand';
import { Plant, PlantStatus, PlantLifecycleEvent } from '@/lib/types';
import { toISODate } from '@/lib/utils/dates';

interface PlantsState {
  plants: Plant[];
  setPlants: (plants: Plant[]) => void;
  addPlant: (plant: Omit<Plant, 'id' | 'createdAt' | 'photoHistory'>) => Promise<Plant>;
  updatePlant: (id: string, updates: Partial<Omit<Plant, 'id'>>) => Promise<void>;
  deletePlant: (id: string) => Promise<void>;
  updatePlantStatus: (id: string, newStatus: PlantStatus) => Promise<void>;
  archivePlant: (id: string, note?: string) => Promise<void>;
  restorePlant: (id: string) => Promise<void>;
}

export const usePlantsStore = create<PlantsState>()((set, get) => ({
  plants: [],

  setPlants: (plants) => set({ plants }),

  addPlant: async (plant) => {
    const res = await fetch('/api/plants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plant),
    });
    if (!res.ok) throw new Error('Kunne ikke lagre plante');
    const newPlant: Plant = await res.json();
    set((state) => ({ plants: [...state.plants, newPlant] }));
    return newPlant;
  },

  updatePlant: async (id, updates) => {
    const res = await fetch(`/api/plants/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Kunne ikke oppdatere plante');
    const updated: Plant = await res.json();
    set((state) => ({
      plants: state.plants.map((p) => (p.id === id ? updated : p)),
    }));
  },

  deletePlant: async (id) => {
    const res = await fetch(`/api/plants/${id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('Kunne ikke slette plante');
    set((state) => ({ plants: state.plants.filter((p) => p.id !== id) }));
  },

  archivePlant: async (id, note) => {
    const plant = get().plants.find((p) => p.id === id);
    if (!plant) return;
    const today = toISODate(new Date());
    const ferdigEvent: PlantLifecycleEvent = {
      type: 'ferdig',
      date: today,
      datePrecision: 'day',
      notes: note || undefined,
    };
    const updates = {
      archivedAt: today,
      lifecycleHistory: [...(plant.lifecycleHistory ?? []), ferdigEvent],
    };
    const res = await fetch(`/api/plants/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Kunne ikke arkivere plante');
    const updated: Plant = await res.json();
    set((state) => ({
      plants: state.plants.map((p) => (p.id === id ? updated : p)),
    }));
  },

  restorePlant: async (id) => {
    const updates = { archivedAt: null };
    const res = await fetch(`/api/plants/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Kunne ikke gjenopprette plante');
    const updated: Plant = await res.json();
    set((state) => ({
      plants: state.plants.map((p) => (p.id === id ? updated : p)),
    }));
  },

  updatePlantStatus: async (id, newStatus) => {
    const plant = get().plants.find((p) => p.id === id);
    if (!plant) return;

    const lifecycleEventType = newStatus === 'dvale' ? 'dvale' : 'vekststart';
    const lifecycleHistory = [
      ...(plant.lifecycleHistory ?? []),
      { type: lifecycleEventType, date: toISODate(new Date()), datePrecision: 'day' as const },
    ];

    const updates = { status: newStatus, lifecycleHistory };
    const res = await fetch(`/api/plants/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Kunne ikke oppdatere status');
    const updated: Plant = await res.json();
    set((state) => ({
      plants: state.plants.map((p) => (p.id === id ? updated : p)),
    }));
  },
}));
