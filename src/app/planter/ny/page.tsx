'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, Loader2, Camera } from 'lucide-react';
import { useToast } from '@/lib/hooks/useToast';
import { Toast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { StageSelector } from '@/components/plants/StageSelector';
import { PotSelector } from '@/components/plants/PotSelector';
import { LifecycleHistoryEditor } from '@/components/plants/LifecycleHistoryEditor';
import { GeminiPlanDisplay } from '@/components/plants/GeminiPlanDisplay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { callGemini, callGeminiWithImage } from '@/lib/gemini/client';
import {
  buildCarePlanPrompt,
  buildQuickInfoPrompt,
  buildPlantIdentifyPrompt,
} from '@/lib/gemini/prompts';
import { parseGeminiJSON, GeminiCarePlanResponse, GeminiPlantInfoResponse, GeminiIdentifyResponse } from '@/lib/gemini/types';
import { GrowthStage, GeminiPlan, PlantLifecycleEvent } from '@/lib/types';
import { formatNorwegianDate } from '@/lib/utils/dates';

export default function NyPlantePage() {
  const router = useRouter();
  const { addPlant, updatePlant } = usePlantsStore();
  const generateTasksForPlant = useTasksStore((s) => s.generateTasksForPlant);
  const { locations, pots, fertilizers, settings } = useSettingsStore();

  const [name, setName] = useState('');
  const [commonName, setCommonName] = useState('');
  const [latinName, setLatinName] = useState('');
  const [plantType, setPlantType] = useState<'staude' | 'ettårig'>('ettårig');
  const [stage, setStage] = useState<GrowthStage>('frø');
  const [locationId, setLocationId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [potId, setPotId] = useState<string | undefined>();
  const [photoFile, setPhotoFile] = useState<File | undefined>();
  const [photoPreview, setPhotoPreview] = useState<string | undefined>();
  const [notes, setNotes] = useState('');
  const [lifecycleHistory, setLifecycleHistory] = useState<PlantLifecycleEvent[]>([]);
  const [geminiPlan, setGeminiPlan] = useState<GeminiPlan | undefined>();
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiSuggestedStage, setGeminiSuggestedStage] = useState<GrowthStage | undefined>();
  const [quickInfoLoading, setQuickInfoLoading] = useState(false);
  const [identifyLoading, setIdentifyLoading] = useState(false);
  const lastFetchedName = useRef('');
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const { toast, showToast, dismissToast } = useToast();

  const selectedLocation = locations.find((l) => l.id === locationId);
  const availableZones = selectedLocation?.zones ?? [];
  const isOutdoor = selectedLocation?.isOutdoor ?? false;

  async function handleNameBlur() {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === lastFetchedName.current.toLowerCase()) return;
    lastFetchedName.current = trimmed;
    setQuickInfoLoading(true);
    try {
      const prompt = buildQuickInfoPrompt(name.trim());
      const text = await callGemini(prompt, settings.geminiModel);
      const info = parseGeminiJSON<GeminiPlantInfoResponse>(text);
      if (info.latinName) setLatinName(info.latinName);
      if (info.type) setPlantType(info.type);
      if (info.suggestedStage) {
        setGeminiSuggestedStage(info.suggestedStage);
        setStage(info.suggestedStage);
      }
      if (!commonName && name.trim()) setCommonName(name.trim().charAt(0).toUpperCase() + name.trim().slice(1));
    } catch (e) {
      console.error('Quick info feil:', e);
    } finally {
      setQuickInfoLoading(false);
    }
  }

  async function handleGeneratePlan() {
    if (!name.trim()) {
      showToast('Plantenavn er påkrevd.');
      return;
    }

    const location = locations.find((l) => l.id === locationId);
    const zone = location?.zones.find((z) => z.id === zoneId);
    const pot = pots.find((p) => p.id === potId);

    setGeminiLoading(true);
    try {
      const today = new Date();
      const prompt = buildCarePlanPrompt({
        name: name.trim(),
        latinName: latinName || undefined,
        type: plantType,
        stage,
        today: formatNorwegianDate(today),
        locationDesc: location?.description ?? location?.name ?? '',
        zoneDesc: zone?.description ?? zone?.name ?? '',
        lightCondition: zone?.lightCondition ?? 'halvskygge',
        isRainExposed: zone?.isRainExposed ?? false,
        potSizeLiters: pot?.sizeLiters,
        city: settings.city,
        fertilizers,
        lifecycleHistory,
      });

      const text = await callGemini(prompt, settings.geminiModel);
      const response = parseGeminiJSON<GeminiCarePlanResponse>(text);

      const plan: GeminiPlan = {
        generatedAt: new Date().toISOString(),
        stage,
        wateringIntervalDays: response.wateringIntervalDays,
        wateringNotes: response.wateringNotes,
        fertilizingIntervalDays: response.fertilizingIntervalDays,
        fertilizingRecommendedType: response.fertilizingRecommendedType,
        fertilizingDosageNote: response.fertilizingDosageNote,
        repottingDates: response.repottingDates,
        hyppingDates: response.hyppingDates,
        hardeningSchedule: response.hardeningSchedule,
        annualPlan: response.annualPlan,
        generalNotes: response.generalNotes,
        seasonalAdjustments: response.seasonalAdjustments,
      };
      setGeminiPlan(plan);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Noe gikk galt med Gemini.');
    } finally {
      setGeminiLoading(false);
    }
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));

    setIdentifyLoading(true);
    try {
      const prompt = buildPlantIdentifyPrompt(
        formatNorwegianDate(new Date()),
        settings.city
      );
      const text = await callGeminiWithImage(prompt, file, settings.geminiModel);
      const info = parseGeminiJSON<GeminiIdentifyResponse>(text);
      if (info.name && !name.trim()) {
        setName(info.name);
        lastFetchedName.current = info.name.toLowerCase();
      }
      if (info.latinName) setLatinName(info.latinName);
      if (info.type) setPlantType(info.type);
      if (info.suggestedStage) {
        setGeminiSuggestedStage(info.suggestedStage);
        setStage(info.suggestedStage);
      }
      if (info.notes && !notes.trim()) setNotes(info.notes);
      if (!commonName && info.name) setCommonName(info.name.charAt(0).toUpperCase() + info.name.slice(1));
    } catch (e) {
      console.error('Bildeidentifisering feilet:', e);
    } finally {
      setIdentifyLoading(false);
    }
  }

  async function handleSave() {
    const missing: string[] = [];
    if (!name.trim()) missing.push('plantenavn');
    if (!locationId) missing.push('lokasjon');
    if (!zoneId) missing.push('sone');
    if (missing.length > 0) {
      showToast(`Mangler: ${missing.join(', ')}.`);
      return;
    }
    setSaving(true);
    try {
      const newPlant = await addPlant({
        name: name.trim(),
        commonName: commonName.trim() || undefined,
        latinName: latinName.trim() || undefined,
        type: plantType,
        growthStage: stage,
        locationId,
        zoneId,
        potId,
        photo: undefined,
        lifecycleHistory,
        geminiPlan,
        notes: notes.trim() || undefined,
      });

      if (photoFile) {
        const fd = new FormData();
        fd.append('photo', photoFile);
        const photoRes = await fetch(`/api/plants/${newPlant.id}/photo`, {
          method: 'POST',
          body: fd,
        });
        if (photoRes.ok) {
          const { photo } = await photoRes.json();
          await updatePlant(newPlant.id, { photo });
        }
      }

      await generateTasksForPlant({ ...newPlant, geminiPlan });
      router.push('/planter');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Kunne ikke lagre plante.');
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Legg til plante" backHref="/planter" />

      <div className="px-4 py-4 pb-24 flex flex-col gap-4 max-w-lg mx-auto">
        {/* Photo — top of form, tap to pick */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="relative w-32 h-32 rounded-2xl overflow-hidden border-2 border-dashed border-[#D4E0CC] bg-[#F0F4EC] flex flex-col items-center justify-center gap-1 hover:bg-[#E8F0E0] transition-colors active:scale-95 select-none"
          >
            {photoPreview ? (
              <img src={photoPreview} alt="Plantefoto" className="w-full h-full object-cover" />
            ) : (
              <>
                <Camera size={28} className="text-[#7BAE4F]" />
                <span className="text-xs text-[#8FA882] text-center px-2">Bilde av plante eller frøpose</span>
              </>
            )}
            {identifyLoading && (
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <Loader2 size={24} className="text-white animate-spin" />
              </div>
            )}
          </button>
          {photoPreview && !identifyLoading && (
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="text-xs text-[#7BAE4F] underline"
            >
              Bytt bilde
            </button>
          )}
          {identifyLoading && (
            <p className="text-xs text-[#7BAE4F]">Identifiserer med Gemini…</p>
          )}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
            className="hidden"
          />
        </div>

        {/* Plant name */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Plantenavn *</label>
          <Input
            placeholder="F.eks. Tomat, Basilikum…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={handleNameBlur}
            onKeyDown={(e) => { if (e.key === 'Enter') handleNameBlur(); }}
            className="h-10"
          />
          {quickInfoLoading && (
            <div className="flex items-center gap-1.5 text-xs text-[#7BAE4F]">
              <Loader2 size={12} className="animate-spin shrink-0" />
              <span>Henter planteinformasjon med Gemini…</span>
            </div>
          )}
        </div>

        {/* Common name */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Visningsnavn</label>
          <Input
            placeholder="Hva vil du kalle den?"
            value={commonName}
            onChange={(e) => setCommonName(e.target.value)}
            className="h-10"
          />
        </div>

        {/* Latin name */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Latinsk navn</label>
          <Input
            placeholder="Latinsk navn (valgfritt)"
            value={latinName}
            onChange={(e) => setLatinName(e.target.value)}
            className="h-10"
          />
        </div>

        {/* Stage selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Vekststadium</label>
          <StageSelector
            value={stage}
            onChange={setStage}
            geminiSuggested={geminiSuggestedStage}
          />
        </div>

        {/* Plant type */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Plantetype</label>
          <div className="flex gap-2">
            {(['ettårig', 'staude'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPlantType(t)}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  plantType === t
                    ? 'bg-[#2D5016] text-white border-[#2D5016]'
                    : 'bg-white text-[#2D5016] border-[#D4E0CC] hover:bg-[#F0F4EC]'
                }`}
              >
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Location */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Lokasjon</label>
          <Select
            value={locationId}
            onValueChange={(v) => {
              setLocationId(v ?? '');
              setZoneId('');
              setPotId(undefined);
            }}
            items={Object.fromEntries(locations.map((l) => [l.id, l.name]))}
          >
            <SelectTrigger className="w-full h-10">
              <SelectValue placeholder="Velg lokasjon…" />
            </SelectTrigger>
            <SelectContent>
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Pot selector (outdoor only) — comes before zone, auto-fills zone */}
        {locationId && isOutdoor && (
          <PotSelector
            locationId={locationId}
            zones={availableZones}
            value={potId}
            onChange={(pid, zid) => {
              setPotId(pid);
              setZoneId(zid ?? '');
            }}
            pots={pots}
          />
        )}

        {/* Zone — only shown if no pot selected (pot auto-fills zone) */}
        {locationId && !potId && (
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#2D5016]">Sone</label>
            <Select
              value={zoneId}
              onValueChange={(v) => setZoneId(v ?? '')}
              items={Object.fromEntries(availableZones.map((z) => [z.id, z.name]))}
            >
              <SelectTrigger className="w-full h-10">
                <SelectValue placeholder="Velg sone…" />
              </SelectTrigger>
              <SelectContent>
                {availableZones.map((z) => (
                  <SelectItem key={z.id} value={z.id}>
                    {z.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Notes */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Notater (valgfritt)</label>
          <Textarea
            placeholder="Egne merknader om planten…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-20 resize-none"
          />
        </div>

        {/* Lifecycle history */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Historikk (valgfritt)</label>
          <LifecycleHistoryEditor value={lifecycleHistory} onChange={setLifecycleHistory} />
        </div>

        {/* Gemini plan button */}
        <Button
          type="button"
          onClick={handleGeneratePlan}
          disabled={geminiLoading}
          className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-10 gap-2 w-full"
        >
          {geminiLoading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Sparkles size={16} />
          )}
          {geminiLoading ? 'Genererer…' : 'Generer pleieplan med Gemini'}
        </Button>

        <GeminiPlanDisplay plan={geminiPlan} isLoading={geminiLoading} />

        {/* Save button */}
        <Button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-11 w-full font-semibold"
        >
          {saving ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
          {saving ? 'Lagrer…' : 'Lagre plante'}
        </Button>
      </div>

      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
