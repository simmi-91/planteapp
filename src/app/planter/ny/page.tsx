'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, Loader2, Camera, ImageIcon } from 'lucide-react';
import { useToast } from '@/lib/hooks/useToast';
import { Toast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { PotSelector } from '@/components/plants/PotSelector';
import { LocationCombobox } from '@/components/plants/LocationCombobox';
import { ZoneCombobox } from '@/components/plants/ZoneCombobox';
import { LifecycleHistoryEditor } from '@/components/plants/LifecycleHistoryEditor';
import { GeminiPlanDisplay } from '@/components/plants/GeminiPlanDisplay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { callGemini, callGeminiWithImage } from '@/lib/gemini/client';
import {
  buildCarePlanPrompt,
  buildQuickInfoPrompt,
  buildPlantIdentifyPrompt,
} from '@/lib/gemini/prompts';
import { parseGeminiJSON, GeminiCarePlanResponse, GeminiPlantInfoResponse, GeminiIdentifyResponse, PlantAlternative } from '@/lib/gemini/types';
import { GeminiPlan, PlantLifecycleEvent } from '@/lib/types';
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
  const [locationId, setLocationId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [potId, setPotId] = useState<string | undefined>();
  const [inGround, setInGround] = useState(false);
  const [potDiameterCm, setPotDiameterCm] = useState('');
  const [potHeightCm, setPotHeightCm] = useState('');
  const [photoFile, setPhotoFile] = useState<File | undefined>();
  const [photoPreview, setPhotoPreview] = useState<string | undefined>();
  const [notes, setNotes] = useState('');
  const [lifecycleHistory, setLifecycleHistory] = useState<PlantLifecycleEvent[]>([]);
  const [geminiPlan, setGeminiPlan] = useState<GeminiPlan | undefined>();
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [quickInfoLoading, setQuickInfoLoading] = useState(false);
  const [identifyLoading, setIdentifyLoading] = useState(false);
  const [plantAlternatives, setPlantAlternatives] = useState<PlantAlternative[]>([]);
  const lastFetchedName = useRef('');
  const notesAreAiGenerated = useRef(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const { toast, showToast, dismissToast } = useToast();
  const [createdLocOrZone, setCreatedLocOrZone] = useState<
    { type: 'location'; id: string } | { type: 'zone'; locationId: string; id: string } | null
  >(null);

  const selectedLocation = locations.find((l) => l.id === locationId);
  const availableZones = selectedLocation?.zones ?? [];
  const isOutdoor = selectedLocation?.isOutdoor ?? false;

  async function handleNameBlur() {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === lastFetchedName.current.toLowerCase()) return;
    lastFetchedName.current = trimmed;
    setQuickInfoLoading(true);
    setPlantAlternatives([]);
    try {
      const prompt = buildQuickInfoPrompt(name.trim());
      const text = await callGemini(prompt, settings.geminiModel);
      const info = parseGeminiJSON<GeminiPlantInfoResponse>(text);
      if (info.latinName) setLatinName(info.latinName);
      if (info.type) setPlantType(info.type);
      if (name.trim()) setCommonName(name.trim().charAt(0).toUpperCase() + name.trim().slice(1));
      if (info.alternatives && info.alternatives.length > 0) setPlantAlternatives(info.alternatives);
      if (notesAreAiGenerated.current) {
        setNotes('');
        notesAreAiGenerated.current = false;
      }
    } catch (e) {
      console.error('Quick info feil:', e);
    } finally {
      setQuickInfoLoading(false);
    }
  }

  function handleRetrySearch() {
    lastFetchedName.current = '';
    setPlantAlternatives([]);
    handleNameBlur();
  }

  function applyAlternative(alt: PlantAlternative) {
    setName(alt.name);
    if (alt.latinName) setLatinName(alt.latinName);
    setPlantType(alt.type);
    setCommonName(alt.name.charAt(0).toUpperCase() + alt.name.slice(1));
    lastFetchedName.current = alt.name.toLowerCase();
    setPlantAlternatives([]);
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
        status: 'aktiv',
        today: formatNorwegianDate(today),
        locationDesc: location?.description ?? location?.name ?? '',
        zoneDesc: zone?.description ?? zone?.name ?? '',
        lightCondition: zone?.lightCondition ?? 'halvskygge',
        isRainExposed: zone?.isRainExposed ?? false,
        potSizeLiters: pot?.sizeLiters,
        inGround,
        potDiameterCm: potDiameterCm ? Number(potDiameterCm) : undefined,
        potHeightCm: potHeightCm ? Number(potHeightCm) : undefined,
        city: settings.city,
        fertilizers,
        lifecycleHistory,
        notes: notes.trim() || undefined,
        luxSummer: zone?.luxSummer,
        luxWinter: zone?.luxWinter,
        windowDirection: zone?.windowDirection,
        distanceToWindowM: zone?.distanceToWindowM,
        tempSummerAvg: location?.tempSummerAvg,
        tempWinterAvg: location?.tempWinterAvg,
      });

      const text = await callGemini(prompt, settings.geminiModel);
      const response = parseGeminiJSON<GeminiCarePlanResponse>(text);

      const plan: GeminiPlan = {
        generatedAt: new Date().toISOString(),
        generatedAtStage: 'aktiv',
        wateringIntervalDays: response.wateringIntervalDays,
        wateringNotes: response.wateringNotes,
        fertilizingIntervalDays: response.fertilizingIntervalDays,
        fertilizingRecommendedType: response.fertilizingRecommendedType,
        fertilizingDosageNote: response.fertilizingDosageNote,
        repottingDates: response.repottingDates,
        repottingNotes: response.repottingNotes,
        hyppingDates: response.hyppingDates,
        hyppingNotes: response.hyppingNotes,
        pruningDates: response.pruningDates,
        pruningNotes: response.pruningNotes,
        mistingIntervalDays: response.mistingIntervalDays,
        mistingNotes: response.mistingNotes,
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
    e.target.value = '';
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
      if (info.name) {
        setName(info.name);
        lastFetchedName.current = info.name.toLowerCase();
        setCommonName(info.name.charAt(0).toUpperCase() + info.name.slice(1));
      }
      if (info.latinName) setLatinName(info.latinName);
      if (info.type) setPlantType(info.type);
      if (info.notes && (!notes.trim() || notesAreAiGenerated.current)) {
        setNotes(info.notes);
        notesAreAiGenerated.current = true;
      }
      if (info.alternatives && info.alternatives.length > 0) setPlantAlternatives(info.alternatives);
    } catch (e) {
      console.error('Bildeidentifisering feilet:', e);
    } finally {
      setIdentifyLoading(false);
    }
  }

  async function handleSave() {
    // Guards against a double-click/double-tap firing two overlapping saves
    // before the disabled-button re-render lands, which would each create a
    // full duplicate set of tasks for the new plant.
    if (saving) return;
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
        status: 'aktiv',
        locationId,
        zoneId,
        potId,
        inGround: inGround || undefined,
        potDiameterCm: potDiameterCm ? Number(potDiameterCm) : undefined,
        potHeightCm: potHeightCm ? Number(potHeightCm) : undefined,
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

      if (createdLocOrZone?.type === 'location') {
        router.replace(`/innstillinger/lokasjoner?ny=${createdLocOrZone.id}&type=location`);
      } else if (createdLocOrZone?.type === 'zone') {
        router.replace(
          `/innstillinger/lokasjoner?ny=${createdLocOrZone.id}&type=zone&loc=${createdLocOrZone.locationId}`
        );
      } else {
        router.replace('/planter');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Kunne ikke lagre plante.');
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Legg til plante" backHref="/planter" />

      <div className="px-4 py-4 pb-24 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4 max-w-lg mx-auto">
        {/* Photo */}
        <div className="flex gap-3 items-start md:col-span-2">
          <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-[#D4E0CC] bg-[#F0F4EC] flex items-center justify-center shrink-0">
            {photoPreview ? (
              <img src={photoPreview} alt="Plantefoto" className="w-full h-full object-cover" />
            ) : (
              <Camera size={28} className="text-[#D4E0CC]" />
            )}
            {identifyLoading && (
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <Loader2 size={20} className="text-white animate-spin" />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 flex-1">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={identifyLoading}
              className="flex items-center justify-center gap-1.5 h-9 rounded-lg border border-[#D4E0CC] bg-[#F0F4EC] text-sm text-[#2D5016] font-medium hover:bg-[#E8F0E0] transition-colors disabled:opacity-50"
            >
              <Camera size={15} />
              {photoPreview ? 'Ta nytt bilde' : 'Ta bilde'}
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              disabled={identifyLoading}
              className="flex items-center justify-center gap-1.5 h-9 rounded-lg border border-[#D4E0CC] bg-white text-sm text-[#2D5016] hover:bg-[#F0F4EC] transition-colors disabled:opacity-50"
            >
              <ImageIcon size={15} />
              {photoPreview ? 'Last opp fra galleri' : 'Velg fra galleri'}
            </button>
            {identifyLoading && (
              <p className="text-xs text-[#7BAE4F]">Identifiserer med Gemini…</p>
            )}
          </div>
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handlePhotoChange} className="hidden" />
          <input ref={galleryInputRef} type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
        </div>

        {/* Plant name */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Plantenavn *</label>
          <Input
            placeholder="F.eks. Tomat, Basilikum…"
            value={name}
            onChange={(e) => { setName(e.target.value); setPlantAlternatives([]); }}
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
          {!quickInfoLoading && plantAlternatives.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs text-[#8FA882]">Andre forslag — klikk for å bruke:</p>
              <div className="flex flex-wrap gap-2">
                {plantAlternatives.map((alt) => (
                  <button
                    key={alt.name}
                    type="button"
                    onClick={() => applyAlternative(alt)}
                    className="flex flex-col items-start px-3 py-1.5 rounded-lg border border-[#D4E0CC] bg-white hover:bg-[#F0F4EC] text-left transition-colors"
                  >
                    <span className="text-xs font-medium text-[#2D5016]">{alt.name}</span>
                    {alt.latinName && <span className="text-[10px] text-[#8FA882] italic">{alt.latinName}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!quickInfoLoading && name.trim() && latinName && (
            <button
              type="button"
              onClick={handleRetrySearch}
              className="self-start text-xs text-[#8FA882] hover:text-[#2D5016] underline underline-offset-2 transition-colors"
            >
              Feil plante? Søk på nytt
            </button>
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
            placeholder="Latinsk navn"
            value={latinName}
            onChange={(e) => setLatinName(e.target.value)}
            className="h-10"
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

        {/* Location + Zone */}
        <div className="flex flex-wrap gap-3 md:col-span-2">
          <div className="flex flex-col gap-1.5 flex-1 min-w-40">
            <label className="text-sm font-medium text-[#2D5016]">Lokasjon *</label>
            <LocationCombobox
              value={locationId}
              onChange={(v) => {
                setLocationId(v);
                setZoneId('');
                setPotId(undefined);
              }}
              onCreated={(loc) => setCreatedLocOrZone({ type: 'location', id: loc.id })}
            />
          </div>

          {locationId && !potId && (
            <div className="flex flex-col gap-1.5 flex-1 min-w-40">
              <label className="text-sm font-medium text-[#2D5016]">Sone *</label>
              <ZoneCombobox
                locationId={locationId}
                value={zoneId}
                onChange={setZoneId}
                onCreated={(zone) => setCreatedLocOrZone({ type: 'zone', locationId, id: zone.id })}
              />
            </div>
          )}
        </div>
        {createdLocOrZone && (
          <p className="text-xs text-[#8FA882] -mt-2 md:col-span-2">
            {createdLocOrZone.type === 'location' ? 'Ny lokasjon' : 'Ny sone'} opprettes med
            standardverdier. Du sendes til innstillinger for å fylle inn flere detaljer etter lagring.
          </p>
        )}

        {/* Pot selector (outdoor only) — comes before zone, auto-fills zone */}
        {locationId && (
          <div className="flex flex-col gap-4 md:col-span-2">
            <PotSelector
              locationId={locationId}
              zones={availableZones}
              value={potId}
              inGround={inGround}
              onChange={(pid, zid, ground) => {
                setPotId(pid);
                setZoneId(zid ?? '');
                setInGround(ground);
                if (pid || ground) { setPotDiameterCm(''); setPotHeightCm(''); }
              }}
              pots={pots}
            />
            {!potId && !inGround && (
              <div className="flex gap-3">
                <div className="flex flex-col gap-1 flex-1">
                  <label className="text-xs text-[#8FA882]">Ø diameter (cm)</label>
                  <input
                    type="number"
                    min="1"
                    value={potDiameterCm}
                    onChange={(e) => setPotDiameterCm(e.target.value)}
                    placeholder="f.eks. 20"
                    className="h-9 w-full rounded-lg border border-[#D4E0CC] px-3 text-sm text-[#2D5016] bg-white focus:outline-none focus:ring-2 focus:ring-[#7BAE4F]"
                  />
                </div>
                <div className="flex flex-col gap-1 flex-1">
                  <label className="text-xs text-[#8FA882]">Høyde (cm)</label>
                  <input
                    type="number"
                    min="1"
                    value={potHeightCm}
                    onChange={(e) => setPotHeightCm(e.target.value)}
                    placeholder="f.eks. 18"
                    className="h-9 w-full rounded-lg border border-[#D4E0CC] px-3 text-sm text-[#2D5016] bg-white focus:outline-none focus:ring-2 focus:ring-[#7BAE4F]"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Notes */}
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label className="text-sm font-medium text-[#2D5016]">Notater</label>
          <Textarea
            placeholder="Egne merknader om planten…"
            value={notes}
            onChange={(e) => { setNotes(e.target.value); notesAreAiGenerated.current = false; }}
            className="min-h-20 resize-none"
          />
        </div>

        {/* Lifecycle history */}
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label className="text-sm font-medium text-[#2D5016]">Historikk</label>
          <LifecycleHistoryEditor value={lifecycleHistory} onChange={setLifecycleHistory} />
        </div>

        {/* Gemini plan button */}
        <Button
          type="button"
          onClick={handleGeneratePlan}
          disabled={geminiLoading}
          className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-10 gap-2 w-full md:col-span-2"
        >
          {geminiLoading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Sparkles size={16} />
          )}
          {geminiLoading ? 'Genererer…' : 'Generer pleieplan med Gemini'}
        </Button>

        <div className="md:col-span-2">
          <GeminiPlanDisplay plan={geminiPlan} isLoading={geminiLoading} />
        </div>

        <p className="text-xs text-[#8FA882] md:col-span-2">* Obligatorisk felt</p>

        {/* Save button */}
        <Button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-11 w-full font-semibold md:col-span-2"
        >
          {saving ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
          {saving ? 'Lagrer…' : 'Lagre plante'}
        </Button>
      </div>

      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
