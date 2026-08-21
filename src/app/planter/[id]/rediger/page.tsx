'use client';

import { use, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, Loader2, Camera, ImageIcon } from 'lucide-react';
import { useToast } from '@/lib/hooks/useToast';
import { Toast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { PotSelector } from '@/components/plants/PotSelector';
import { LocationCombobox } from '@/components/plants/LocationCombobox';
import { ZoneCombobox } from '@/components/plants/ZoneCombobox';
import { GeminiPlanDisplay } from '@/components/plants/GeminiPlanDisplay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { callGemini } from '@/lib/gemini/client';
import { buildCarePlanPrompt } from '@/lib/gemini/prompts';
import { parseGeminiJSON, GeminiCarePlanResponse } from '@/lib/gemini/types';
import { PlantStatus, GeminiPlan } from '@/lib/types';
import { formatNorwegianDate } from '@/lib/utils/dates';

export default function RedigerPlantePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const plants = usePlantsStore((s) => s.plants);
  const { updatePlant } = usePlantsStore();
  const { tasks, deleteTasksForPlant, generateTasksForPlant } = useTasksStore();
  const { locations, pots, fertilizers, settings } = useSettingsStore();

  const plant = plants.find((p) => p.id === id);

  const [name, setName] = useState(plant?.name ?? '');
  const [commonName, setCommonName] = useState(plant?.commonName ?? '');
  const [latinName, setLatinName] = useState(plant?.latinName ?? '');
  const [plantType, setPlantType] = useState<'staude' | 'ettårig'>(plant?.type ?? 'ettårig');
  const [status, setStatus] = useState<PlantStatus>(plant?.status ?? 'aktiv');
  const [locationId, setLocationId] = useState(plant?.locationId ?? '');
  const [zoneId, setZoneId] = useState(plant?.zoneId ?? '');
  const [potId, setPotId] = useState<string | undefined>(plant?.potId);
  const [inGround, setInGround] = useState(plant?.inGround ?? false);
  const [potDiameterCm, setPotDiameterCm] = useState(plant?.potDiameterCm?.toString() ?? '');
  const [potHeightCm, setPotHeightCm] = useState(plant?.potHeightCm?.toString() ?? '');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(plant?.photo);
  const [newPhotoFile, setNewPhotoFile] = useState<File | undefined>();
  const [notes, setNotes] = useState(plant?.notes ?? '');
  const [geminiPlan, setGeminiPlan] = useState<GeminiPlan | undefined>(plant?.geminiPlan);
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const { toast, showToast, dismissToast } = useToast();
  const [createdLocOrZone, setCreatedLocOrZone] = useState<
    { type: 'location'; id: string } | { type: 'zone'; locationId: string; id: string } | null
  >(null);

  const isDirty =
    name.trim() !== (plant?.name ?? '') ||
    commonName.trim() !== (plant?.commonName ?? '') ||
    latinName.trim() !== (plant?.latinName ?? '') ||
    plantType !== plant?.type ||
    status !== plant?.status ||
    locationId !== plant?.locationId ||
    zoneId !== plant?.zoneId ||
    potId !== plant?.potId ||
    notes.trim() !== (plant?.notes ?? '') ||
    geminiPlan !== plant?.geminiPlan ||
    !!newPhotoFile;

  if (!plant) {
    return (
      <>
        <PageHeader title="Rediger plante" backHref="/planter" />
        <div className="p-4 text-center text-[#8FA882]">Planten ble ikke funnet.</div>
      </>
    );
  }

  const selectedLocation = locations.find((l) => l.id === locationId);
  const availableZones = selectedLocation?.zones ?? [];
  const isOutdoor = selectedLocation?.isOutdoor ?? false;

  async function handleGeneratePlan() {
    const location = locations.find((l) => l.id === locationId);
    const zone = location?.zones.find((z) => z.id === zoneId);
    const pot = pots.find((p) => p.id === potId);

    setGeminiLoading(true);
    try {
      const today = new Date();
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 90);
      const cutoffISO = cutoff.toISOString();
      const recentLog = tasks
        .filter((t) => t.plantId === id && t.completedAt && t.completedAt >= cutoffISO)
        .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!))
        .map((t) => ({
          date: new Date(t.completedAt!).toLocaleDateString('nb-NO', { day: '2-digit', month: '2-digit', year: 'numeric' }),
          taskType: t.type.charAt(0).toUpperCase() + t.type.slice(1),
          fertilizerName: t.fertilizerUsed
            ? (fertilizers.find((f) => f.id === t.fertilizerUsed)?.name ?? undefined)
            : undefined,
          fertilizerRole: t.fertilizerUsed
            ? (fertilizers.find((f) => f.id === t.fertilizerUsed)?.role ?? undefined)
            : undefined,
          note: t.note,
        }));

      const prompt = buildCarePlanPrompt({
        name: name.trim(),
        latinName: latinName || undefined,
        type: plantType,
        status,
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
        lifecycleHistory: plant?.lifecycleHistory,
        recentLog,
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
        generatedAtStage: status,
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

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setNewPhotoFile(file);
    setPhotoUrl(URL.createObjectURL(file));
  }

  async function handleSave() {
    // Guards against a double-click/double-tap firing two overlapping saves
    // before the disabled-button re-render lands — each would independently
    // delete-then-regenerate this plant's tasks, leaving duplicates.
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
      let finalPhotoUrl = photoUrl;

      if (newPhotoFile) {
        const fd = new FormData();
        fd.append('photo', newPhotoFile);
        const photoRes = await fetch(`/api/plants/${id}/photo`, {
          method: 'POST',
          body: fd,
        });
        if (photoRes.ok) {
          const data = await photoRes.json();
          finalPhotoUrl = data.photo;
        }
      }

      await updatePlant(id, {
        name: name.trim(),
        commonName: commonName.trim() || undefined,
        latinName: latinName.trim() || undefined,
        type: plantType,
        status,
        locationId,
        zoneId,
        potId,
        inGround: inGround || undefined,
        potDiameterCm: potDiameterCm ? Number(potDiameterCm) : undefined,
        potHeightCm: potHeightCm ? Number(potHeightCm) : undefined,
        photo: finalPhotoUrl,
        lifecycleHistory: plant!.lifecycleHistory,
        geminiPlan,
        notes: notes.trim() || undefined,
      });

      const p = plant!;
      if (
        geminiPlan !== p.geminiPlan ||
        locationId !== p.locationId ||
        zoneId !== p.zoneId
      ) {
        await deleteTasksForPlant(id);
        await generateTasksForPlant({ ...p, geminiPlan, status, locationId, zoneId });
      }

      if (createdLocOrZone?.type === 'location') {
        router.replace(`/innstillinger/lokasjoner?ny=${createdLocOrZone.id}&type=location`);
      } else if (createdLocOrZone?.type === 'zone') {
        router.replace(
          `/innstillinger/lokasjoner?ny=${createdLocOrZone.id}&type=zone&loc=${createdLocOrZone.locationId}`
        );
      } else {
        router.replace(`/planter/${id}`);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Kunne ikke lagre endringer.');
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Rediger plante" backHref={`/planter/${id}`} />

      <div className="px-4 py-4 pb-24 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4 max-w-lg mx-auto">
        {/* Plant name */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#2D5016]">Plantenavn *</label>
          <Input
            placeholder="F.eks. Tomat, Basilikum…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10"
          />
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

        {/* Plant type + Status */}
        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1.5 flex-1 min-w-32">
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

          {plantType === 'staude' && (
            <div className="flex flex-col gap-1.5 flex-1 min-w-32">
              <label className="text-sm font-medium text-[#2D5016]">Status</label>
              <div className="flex gap-2">
                {(['aktiv', 'dvale'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                      status === s
                        ? 'bg-[#2D5016] text-white border-[#2D5016]'
                        : 'bg-white text-[#2D5016] border-[#D4E0CC] hover:bg-[#F0F4EC]'
                    }`}
                  >
                    {s === 'aktiv' ? 'Aktiv' : 'I dvale'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Notes */}
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label className="text-sm font-medium text-[#2D5016]">Notater</label>
          <Textarea
            placeholder="Egne merknader om planten…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-20 resize-none"
          />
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

        {/* Photo */}
        <div className="flex gap-3 items-start md:col-span-2">
          <div className="w-24 h-24 rounded-xl overflow-hidden border border-[#D4E0CC] bg-[#F0F4EC] flex items-center justify-center shrink-0">
            {photoUrl ? (
              <img src={photoUrl} alt="Plantefoto" className="w-full h-full object-cover" />
            ) : (
              <Camera size={28} className="text-[#D4E0CC]" />
            )}
          </div>
          <div className="flex flex-col gap-2 flex-1">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 h-9 rounded-lg border border-[#D4E0CC] bg-[#F0F4EC] text-sm text-[#2D5016] font-medium hover:bg-[#E8F0E0] transition-colors"
            >
              <Camera size={15} />
              {photoUrl ? 'Ta nytt bilde' : 'Ta bilde'}
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 h-9 rounded-lg border border-[#D4E0CC] bg-white text-sm text-[#2D5016] hover:bg-[#F0F4EC] transition-colors"
            >
              <ImageIcon size={15} />
              {photoUrl ? 'Last opp fra galleri' : 'Velg fra galleri'}
            </button>
          </div>
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handlePhotoChange} className="hidden" />
          <input ref={galleryInputRef} type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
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
          {geminiLoading ? 'Genererer…' : 'Regenerer pleieplan med Gemini'}
        </Button>

        <div className="md:col-span-2">
          <GeminiPlanDisplay plan={geminiPlan} isLoading={geminiLoading} />
        </div>

        <p className="text-xs text-[#8FA882] md:col-span-2">* Obligatorisk felt</p>

        {/* Save button */}
        <Button
          type="button"
          onClick={handleSave}
          disabled={!isDirty || saving}
          className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-11 w-full font-semibold disabled:opacity-40 disabled:cursor-not-allowed md:col-span-2"
        >
          {saving ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
          {saving ? 'Lagrer…' : 'Lagre endringer'}
        </Button>
      </div>

      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
