'use client';

import { create } from 'zustand';
import { Location, Zone, Pot, Fertilizer, AppSettings, GeminiModelEntry } from '@/lib/types';
import type { SettingsData } from '@/lib/data/db';

interface SettingsState extends SettingsData {
  setAll: (data: SettingsData) => void;
  addLocation: (loc: Omit<Location, 'id'>) => Promise<void>;
  updateLocation: (id: string, updates: Partial<Omit<Location, 'id'>>) => Promise<void>;
  deleteLocation: (id: string) => Promise<void>;
  addZone: (locationId: string, zone: Omit<Zone, 'id'>) => Promise<void>;
  updateZone: (locationId: string, zoneId: string, updates: Partial<Omit<Zone, 'id'>>) => Promise<void>;
  deleteZone: (locationId: string, zoneId: string) => Promise<void>;
  addPot: (pot: Omit<Pot, 'id'>) => Promise<void>;
  updatePot: (id: string, updates: Partial<Omit<Pot, 'id'>>) => Promise<void>;
  deletePot: (id: string) => Promise<void>;
  addFertilizer: (f: Omit<Fertilizer, 'id'>) => Promise<void>;
  updateFertilizer: (id: string, updates: Partial<Omit<Fertilizer, 'id'>>) => Promise<void>;
  deleteFertilizer: (id: string) => Promise<void>;
  updateSettings: (updates: Partial<AppSettings>) => Promise<void>;
  addGeminiModel: (model: GeminiModelEntry) => Promise<void>;
  removeGeminiModel: (id: string) => Promise<void>;
}

async function saveSettings(data: SettingsData): Promise<SettingsData> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Kunne ikke lagre innstillinger');
  return res.json();
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  locations: [],
  pots: [],
  fertilizers: [],
  settings: {
    city: 'Oslo',
    snoozeDefaultDays: 2,
    geminiModel: 'gemini-3.1-flash-lite',
    geminiModels: [
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
      { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    ],
  },

  setAll: (data) => set(data),

  addLocation: async (loc) => {
    const newLoc: Location = { ...loc, id: crypto.randomUUID() };
    const next = { ...get(), locations: [...get().locations, newLoc] };
    const saved = await saveSettings(next);
    set(saved);
  },

  updateLocation: async (id, updates) => {
    const next = {
      ...get(),
      locations: get().locations.map((l) => (l.id === id ? { ...l, ...updates } : l)),
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  deleteLocation: async (id) => {
    const next = { ...get(), locations: get().locations.filter((l) => l.id !== id) };
    const saved = await saveSettings(next);
    set(saved);
  },

  addZone: async (locationId, zone) => {
    const newZone: Zone = { ...zone, id: crypto.randomUUID() };
    const next = {
      ...get(),
      locations: get().locations.map((l) =>
        l.id === locationId ? { ...l, zones: [...l.zones, newZone] } : l
      ),
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  updateZone: async (locationId, zoneId, updates) => {
    const next = {
      ...get(),
      locations: get().locations.map((l) =>
        l.id === locationId
          ? { ...l, zones: l.zones.map((z) => (z.id === zoneId ? { ...z, ...updates } : z)) }
          : l
      ),
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  deleteZone: async (locationId, zoneId) => {
    const next = {
      ...get(),
      locations: get().locations.map((l) =>
        l.id === locationId
          ? { ...l, zones: l.zones.filter((z) => z.id !== zoneId) }
          : l
      ),
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  addPot: async (pot) => {
    const next = { ...get(), pots: [...get().pots, { ...pot, id: crypto.randomUUID() }] };
    const saved = await saveSettings(next);
    set(saved);
  },

  updatePot: async (id, updates) => {
    const next = {
      ...get(),
      pots: get().pots.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  deletePot: async (id) => {
    const next = { ...get(), pots: get().pots.filter((p) => p.id !== id) };
    const saved = await saveSettings(next);
    set(saved);
  },

  addFertilizer: async (f) => {
    const next = {
      ...get(),
      fertilizers: [...get().fertilizers, { ...f, id: crypto.randomUUID() }],
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  updateFertilizer: async (id, updates) => {
    const next = {
      ...get(),
      fertilizers: get().fertilizers.map((f) => (f.id === id ? { ...f, ...updates } : f)),
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  deleteFertilizer: async (id) => {
    const next = {
      ...get(),
      fertilizers: get().fertilizers.filter((f) => f.id !== id),
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  updateSettings: async (updates) => {
    const next = { ...get(), settings: { ...get().settings, ...updates } };
    const saved = await saveSettings(next);
    set(saved);
  },

  addGeminiModel: async (model) => {
    const current = get();
    const next = {
      ...current,
      settings: {
        ...current.settings,
        geminiModels: [...current.settings.geminiModels, model],
      },
    };
    const saved = await saveSettings(next);
    set(saved);
  },

  removeGeminiModel: async (id) => {
    const current = get();
    const models = current.settings.geminiModels.filter((m) => m.id !== id);
    const activeModel =
      current.settings.geminiModel === id
        ? (models[0]?.id ?? '')
        : current.settings.geminiModel;
    const next = {
      ...current,
      settings: { ...current.settings, geminiModels: models, geminiModel: activeModel },
    };
    const saved = await saveSettings(next);
    set(saved);
  },
}));
