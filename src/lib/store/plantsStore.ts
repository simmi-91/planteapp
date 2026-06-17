'use client';

import { create } from 'zustand';
import { Plant, GrowthStage, PlantLifecycleEventType } from '@/lib/types';
import { toISODate } from '@/lib/utils/dates';

const STAGE_TO_LIFECYCLE: Partial<Record<GrowthStage, PlantLifecycleEventType>> = {
  spire: 'spire',
  ungplante: 'ungplante',
  voksen: 'voksen',
  blomstring: 'blomstring',
  frøsetting: 'frøsetting',
};

interface PlantsState {
  plants: Plant[];
  setPlants: (plants: Plant[]) => void;
  addPlant: (plant: Omit<Plant, 'id' | 'createdAt' | 'photoHistory'>) => Promise<Plant>;
  updatePlant: (id: string, updates: Partial<Omit<Plant, 'id'>>) => Promise<void>;
  deletePlant: (id: string) => Promise<void>;
  updatePlantStage: (id: string, newStage: GrowthStage) => Promise<void>;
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

  updatePlantStage: async (id, newStage) => {
    const plant = get().plants.find((p) => p.id === id);
    if (!plant) return;

    const photoHistory = plant.photo
      ? [
          ...plant.photoHistory,
          { photo: plant.photo, date: toISODate(new Date()), stage: plant.growthStage },
        ]
      : plant.photoHistory;

    // Delete old photo from server
    if (plant.photo) {
      await fetch(`/api/plants/${id}/photo`, { method: 'DELETE' }).catch(() => {});
    }

    const lifecycleEventType = STAGE_TO_LIFECYCLE[newStage];
    const lifecycleHistory = lifecycleEventType
      ? [
          ...(plant.lifecycleHistory ?? []),
          { type: lifecycleEventType, date: toISODate(new Date()), datePrecision: 'day' as const },
        ]
      : (plant.lifecycleHistory ?? []);

    const updates = { growthStage: newStage, photo: undefined, photoHistory, lifecycleHistory };
    const res = await fetch(`/api/plants/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Kunne ikke oppdatere stadium');
    const updated: Plant = await res.json();
    set((state) => ({
      plants: state.plants.map((p) => (p.id === id ? updated : p)),
    }));
  },
}));
