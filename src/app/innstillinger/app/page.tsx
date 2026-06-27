'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Trash2, Plus, Check } from 'lucide-react';

export default function AppInnstillingerPage() {
  const { settings, updateSettings, addGeminiModel, removeGeminiModel } = useSettingsStore();
  const [newModelId, setNewModelId] = useState('');
  const [newModelLabel, setNewModelLabel] = useState('');

  return (
    <>
      <PageHeader title="App-innstillinger" backHref="/innstillinger" />

      <div className="p-4 space-y-6 max-w-lg mx-auto">
        {/* By */}
        <div className="bg-white rounded-xl border border-plant-border shadow-sm p-4 space-y-3">
          <h2 className="text-sm font-semibold text-plant-primary">Lokasjon</h2>
          <div className="space-y-1.5">
            <Label htmlFor="city-input">By</Label>
            <Input
              id="city-input"
              placeholder="Oslo"
              value={settings.city}
              onChange={(e) => updateSettings({ city: e.target.value })}
            />
            {settings.city && (
              <p className="text-sm text-plant-muted mt-1">
                📍 {settings.city}, Norge
              </p>
            )}
          </div>
        </div>

        {/* Snooze */}
        <div className="bg-white rounded-xl border border-plant-border shadow-sm p-4 space-y-3">
          <h2 className="text-sm font-semibold text-plant-primary">Standard snooze</h2>
          <div className="space-y-1.5">
            <Label>Antall dager</Label>
            <div role="group" aria-label="Antall dager" className="flex gap-2">
              {[1, 2, 3].map((days) => (
                <button
                  key={days}
                  onClick={() => updateSettings({ snoozeDefaultDays: days })}
                  aria-pressed={settings.snoozeDefaultDays === days}
                  className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    settings.snoozeDefaultDays === days
                      ? 'bg-plant-primary text-white border-plant-primary'
                      : 'bg-white text-plant-primary border-plant-border hover:border-plant-accent'
                  }`}
                >
                  {days} dag{days !== 1 ? 'er' : ''}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Gemini modell */}
        <div className="bg-white rounded-xl border border-plant-border shadow-sm p-4 space-y-3">
          <h2 className="text-sm font-semibold text-plant-primary">Gemini-modell</h2>
          <p className="text-xs text-plant-muted">
            Aktiv modell brukes ved neste Gemini-spørring. Trykk på en modell for å aktivere den.
          </p>

          <div className="space-y-2">
            {settings.geminiModels.map((m) => {
              const isActive = settings.geminiModel === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border transition-colors ${
                    isActive
                      ? 'bg-plant-primary border-plant-primary'
                      : 'bg-white border-plant-border'
                  }`}
                >
                  <button
                    onClick={() => updateSettings({ geminiModel: m.id })}
                    aria-pressed={isActive}
                    aria-label={`Velg ${m.label}`}
                    className="flex-1 flex items-center gap-2 text-left"
                  >
                    <span className={`flex-shrink-0 w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      isActive ? 'border-white bg-white' : 'border-plant-muted'
                    }`}>
                      {isActive && <Check size={10} className="text-plant-primary" strokeWidth={3} />}
                    </span>
                    <span className={`text-sm font-medium ${isActive ? 'text-white' : 'text-plant-primary'}`}>
                      {m.label}
                    </span>
                    <span className={`text-xs font-mono ${isActive ? 'text-green-200' : 'text-plant-muted'}`}>
                      {m.id}
                    </span>
                  </button>
                  <button
                    onClick={() => removeGeminiModel(m.id)}
                    disabled={settings.geminiModels.length <= 1}
                    className={`flex-shrink-0 p-1 rounded transition-colors disabled:opacity-30 ${
                      isActive
                        ? 'text-red-200 hover:text-red-100'
                        : 'text-plant-muted hover:text-red-500'
                    }`}
                    aria-label={`Fjern ${m.label}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Legg til modell */}
          <div className="pt-1 border-t border-plant-border space-y-2">
            <p className="text-xs font-medium text-plant-primary">Legg til modell</p>
            <Input
              aria-label="Modell-ID"
              placeholder="Modell-ID  (f.eks. gemini-2.5-pro)"
              value={newModelId}
              onChange={(e) => setNewModelId(e.target.value)}
              className="font-mono text-sm"
            />
            <Input
              aria-label="Visningsnavn"
              placeholder="Visningsnavn  (f.eks. Gemini 2.5 Pro)"
              value={newModelLabel}
              onChange={(e) => setNewModelLabel(e.target.value)}
            />
            <Button
              size="sm"
              disabled={!newModelId.trim() || !newModelLabel.trim()}
              onClick={() => {
                const id = newModelId.trim();
                if (settings.geminiModels.some((m) => m.id === id)) return;
                addGeminiModel({ id, label: newModelLabel.trim() });
                setNewModelId('');
                setNewModelLabel('');
              }}
              className="w-full bg-plant-primary hover:bg-plant-primary/90"
            >
              <Plus size={14} className="mr-1" /> Legg til
            </Button>
          </div>
        </div>

      </div>
    </>
  );
}
