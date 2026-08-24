'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Camera, Loader2, Stethoscope, CheckCircle, ChevronDown, Send, ImagePlus, ArrowLeftRight, RefreshCw, ExternalLink } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { PlantLifecycleEvent } from '@/lib/types';
import { callGeminiChat } from '@/lib/gemini/client';
import { buildDiagnosePrompt, DiagnosePlantContext } from '@/lib/gemini/prompts';
import { useTasksStore } from '@/lib/store/tasksStore';
import { parseGeminiJSON, GeminiDiagnoseResponse } from '@/lib/gemini/types';
import { SimpleMarkdown } from '@/components/ui/SimpleMarkdown';
import { formatNorwegianDate } from '@/lib/utils/dates';
import { useDiagnoseStore, DiagnoseChatMsg } from '@/lib/store/diagnoseStore';

type Severity = NonNullable<GeminiDiagnoseResponse['severity']>;
const SEVERITY_STYLES: Record<Severity, string> = {
  mild: 'bg-green-100 text-green-700',
  moderat: 'bg-amber-100 text-amber-700',
  alvorlig: 'bg-red-100 text-red-700',
};
const SEVERITY_LABELS: Record<Severity, string> = {
  mild: 'Mild',
  moderat: 'Moderat',
  alvorlig: 'Alvorlig',
};
const SEVERITY_TITLES: Record<Severity, string> = {
  mild: 'Mild alvorlighetsgrad – kan behandles rolig',
  moderat: 'Moderat alvorlighetsgrad – bør behandles snart',
  alvorlig: 'Alvorlig – planten trenger rask hjelp',
};

type ChatMsg = DiagnoseChatMsg;

type PickerMode = 'edit' | 'save' | null;

async function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function DiagnosePage() {
  const plants = usePlantsStore((s) => s.plants);
  const updatePlant = usePlantsStore((s) => s.updatePlant);
  const { settings, locations, pots, fertilizers } = useSettingsStore();
  const tasks = useTasksStore((s) => s.tasks);

  // Persistent state (survives navigation within session)
  const {
    photoFile, photoPreview, useOwnPlants, hintText, hintPlantId, userContext,
    chatMessages, geminiHistory, savedPlantId, saved,
    setPhoto, setUseOwnPlants, setHintText, setHintPlantId, setUserContext,
    setChatMessages, setGeminiHistory, setSavedPlantId, setSaved,
    reset: resetStore,
  } = useDiagnoseStore();

  // Ephemeral UI state
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);
  const pickerInputRef = useRef<HTMLInputElement>(null);

  const [chatInput, setChatInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const chatEndRef = useRef<HTMLDivElement>(null);

  type ConfirmState = { type: 'reset' } | { type: 'rediagnose'; plantId: string };
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const chatTextareaRef = useRef<HTMLTextAreaElement>(null);

  const activePlants = plants.filter((p) => !p.archivedAt);

  function plantLabel(plant: (typeof plants)[number]): string {
    const loc = locations.find((l) => l.id === plant.locationId);
    const zone = loc?.zones.find((z) => z.id === plant.zoneId);
    const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
    const parts = [loc?.name, zone?.name, pot?.name].filter(Boolean);
    return parts.length
      ? `${plant.commonName ?? plant.name} — ${parts.join(' · ')}`
      : (plant.commonName ?? plant.name);
  }

  function plantSubLabel(plant: (typeof plants)[number]): string | null {
    const loc = locations.find((l) => l.id === plant.locationId);
    const zone = loc?.zones.find((z) => z.id === plant.zoneId);
    const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
    const parts = [loc?.name, zone?.name, pot?.name].filter(Boolean);
    return parts.length ? parts.join(' · ') : null;
  }

  const distinctNames = [
    ...new Set(activePlants.map((p) => p.commonName ?? p.name)),
  ].sort((a, b) => a.localeCompare(b, 'nb'));

  const filteredPickerOptions = (
    pickerSearch
      ? activePlants.filter((p) =>
          plantLabel(p).toLowerCase().includes(pickerSearch.toLowerCase())
        )
      : activePlants
  )
    .slice()
    .sort((a, b) =>
      (a.commonName ?? a.name).localeCompare(b.commonName ?? b.name, 'nb')
    );

  const selectedHintPlant = hintPlantId
    ? activePlants.find((p) => p.id === hintPlantId)
    : undefined;

  const plantHintForPrompt = useOwnPlants
    ? selectedHintPlant
      ? selectedHintPlant.commonName ?? selectedHintPlant.name
      : ''
    : hintText.trim();

  const inChatPhase = chatMessages.length > 0;
  const diagnosis =
    chatMessages[0]?.role === 'ai' && 'diagnosis' in chatMessages[0]
      ? chatMessages[0].diagnosis
      : undefined;

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerMode(null);
        setPickerSearch('');
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  function openPicker(mode: PickerMode) {
    setPickerMode(mode);
    setPickerSearch('');
    setTimeout(() => pickerInputRef.current?.focus(), 0);
  }

  function selectPlantFromPicker(id: string) {
    setPickerMode(null);
    setPickerSearch('');
    if (pickerMode === 'save') {
      setSavedPlantId(id);
      setSaved(true);
    } else if (inChatPhase) {
      setConfirmState({ type: 'rediagnose', plantId: id });
    } else {
      setHintPlantId(id);
    }
  }


  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setPhoto(file, URL.createObjectURL(file));
    setError(undefined);
  }

  function resetAll() {
    resetStore();
    setChatInput('');
    setPickerMode(null);
    setConfirmState(null);
    setError(undefined);
  }

  function buildPlantContext(plantId: string): DiagnosePlantContext | undefined {
    const plant = activePlants.find((p) => p.id === plantId);
    if (!plant) return undefined;
    const loc = locations.find((l) => l.id === plant.locationId);
    const zone = loc?.zones.find((z) => z.id === plant.zoneId);
    if (!loc || !zone) return undefined;

    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
    const cutoff = ninetyDaysAgo.toISOString().slice(0, 10);

    const TASK_LABELS: Record<string, string> = {
      vanning: 'Vanning',
      gjødsling: 'Gjødsling',
      ompotting: 'Ompotting',
      hypping: 'Hypping',
      sprøyting: 'Bladdusj',
      beskjæring: 'Beskjæring',
      'vekk-opp': 'Vekk fra dvale',
    };

    const recentLog = tasks
      .filter((t) => t.plantId === plantId && t.completedAt && t.completedAt.slice(0, 10) >= cutoff)
      .sort((a, b) => a.completedAt!.localeCompare(b.completedAt!))
      .map((t) => ({
        date: t.completedAt!.slice(0, 10),
        taskType: TASK_LABELS[t.type] ?? t.type,
        fertilizerName: t.fertilizerUsed
          ? (fertilizers.find((f) => f.id === t.fertilizerUsed)?.name ?? undefined)
          : undefined,
        fertilizerRole: t.fertilizerUsed
          ? (fertilizers.find((f) => f.id === t.fertilizerUsed)?.role ?? undefined)
          : undefined,
        note: t.note,
      }));

    const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;

    return {
      name: plant.commonName ?? plant.name,
      latinName: plant.latinName,
      type: plant.type,
      status: plant.status,
      locationName: loc.name,
      locationDescription: loc.description || undefined,
      isOutdoor: loc.isOutdoor,
      zoneName: zone.name,
      zoneDescription: zone.description || undefined,
      windowDirection: zone.windowDirection,
      distanceToWindowM: zone.distanceToWindowM,
      luxSummer: zone.luxSummer,
      luxWinter: zone.luxWinter,
      isRainExposed: zone.isRainExposed,
      hasGrowLight: zone.hasGrowLight,
      hasHeatMat: zone.hasHeatMat,
      potSizeLiters: pot?.sizeLiters,
      inGround: plant.inGround,
      potDiameterCm: plant.potDiameterCm,
      potHeightCm: plant.potHeightCm,
      tempSummerAvg: loc.tempSummerAvg,
      tempWinterAvg: loc.tempWinterAvg,
      notes: plant.notes,
      lifecycleHistory: plant.lifecycleHistory,
      recentLog,
    };
  }

  async function runDiagnosis(hint: string, saveAsPlantId?: string) {
    if (!photoFile) return;
    setChatMessages([]);
    setGeminiHistory([]);
    setSaved(false);
    setLoading(true);
    setError(undefined);
    try {
      const base64 = await readBase64(photoFile);
      const mime = photoFile.type;
      const plantCtx = saveAsPlantId ? buildPlantContext(saveAsPlantId) : undefined;
      const prompt = buildDiagnosePrompt(
        formatNorwegianDate(new Date()),
        settings.city,
        plantCtx ? undefined : (hint || undefined),
        plantCtx,
        userContext || undefined
      );
      const firstContent = {
        role: 'user' as const,
        parts: [{ text: prompt }, { inlineData: { mimeType: mime, data: base64 } }],
      };
      const raw = await callGeminiChat([firstContent], settings.geminiModel);
      const diag = parseGeminiJSON<GeminiDiagnoseResponse>(raw);
      const modelContent = { role: 'model' as const, parts: [{ text: raw }] };
      setGeminiHistory([firstContent, modelContent]);
      setChatMessages([{ role: 'ai', diagnosis: diag, raw }]);
      if (saveAsPlantId !== undefined) setSavedPlantId(saveAsPlantId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Noe gikk galt. Prøv igjen.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAnalyze() {
    await runDiagnosis(plantHintForPrompt, hintPlantId || undefined);
  }

  async function handleConfirm() {
    if (!confirmState) return;
    const cs = confirmState;
    setConfirmState(null);
    if (cs.type === 'reset') {
      resetAll();
    } else {
      const { plantId } = cs;
      setHintPlantId(plantId);
      if (plantId) setUseOwnPlants(true);

      const newPlant = plantId ? activePlants.find((p) => p.id === plantId) : undefined;
      const newHint = newPlant ? (newPlant.commonName ?? newPlant.name) : '';
      await runDiagnosis(newHint, plantId || undefined);
    }
  }

  async function sendChatMessage() {
    const text = chatInput.trim();
    if (!text || loading) return;
    setChatInput('');
    if (chatTextareaRef.current) chatTextareaRef.current.style.height = '2.5rem';
    setChatMessages((prev) => [...prev, { role: 'user', text }]);
    setLoading(true);
    setError(undefined);
    const newUserContent = { role: 'user' as const, parts: [{ text }] };
    const newHistory = [...geminiHistory, newUserContent];
    try {
      const responseText = await callGeminiChat(newHistory, settings.geminiModel);
      const modelContent = { role: 'model' as const, parts: [{ text: responseText }] };
      setGeminiHistory([...newHistory, modelContent]);
      setChatMessages((prev) => [...prev, { role: 'ai', text: responseText }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Noe gikk galt.');
      setChatMessages((prev) => prev.slice(0, -1));
      setChatInput(text);
    } finally {
      setLoading(false);
    }
  }

  function renderPicker(mode: PickerMode) {
    const isSave = mode === 'save';
    return (
      <div className="relative mt-2" ref={isSave ? undefined : pickerRef}>
        {pickerMode === mode ? (
          <input
            ref={pickerInputRef}
            type="text"
            value={pickerSearch}
            onChange={(e) => setPickerSearch(e.target.value)}
            placeholder="Søk etter plante…"
            className="w-full h-10 px-3 pr-8 rounded-lg border border-[#7BAE4F] bg-white text-sm text-[#2D5016] outline-none ring-2 ring-[#7BAE4F]/20"
          />
        ) : (
          <button
            type="button"
            onClick={() => openPicker(mode)}
            className="w-full h-10 px-3 pr-8 rounded-lg border border-[#D4E0CC] bg-white text-sm text-left hover:bg-[#F0F4EC] transition-colors"
          >
            {selectedHintPlant && !isSave ? (
              <span className="text-[#2D5016]">{plantLabel(selectedHintPlant)}</span>
            ) : (
              <span className="text-[#8FA882]">Velg plante…</span>
            )}
          </button>
        )}
        <ChevronDown
          size={16}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8FA882] pointer-events-none"
        />
        {pickerMode === mode && (
          <div className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-[#D4E0CC] rounded-lg shadow-lg max-h-52 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                setPickerMode(null);
                if (isSave) { setSavedPlantId(null); setSaved(true); }
                else if (inChatPhase) { setConfirmState({ type: 'rediagnose', plantId: '' }); }
                else { setHintPlantId(''); }
              }}
              className="w-full text-left px-3 py-2 text-sm text-[#8FA882] hover:bg-[#F0F4EC]"
            >
              Ingen spesifikk plante
            </button>
            {filteredPickerOptions.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#8FA882]">Ingen treff</p>
            ) : (
              filteredPickerOptions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectPlantFromPicker(p.id)}
                  className={`w-full text-left px-3 py-2 hover:bg-[#F0F4EC] transition-colors ${
                    p.id === (isSave ? savedPlantId : hintPlantId)
                      ? 'bg-[#F0F4EC] font-medium'
                      : ''
                  }`}
                >
                  <p className="text-sm text-[#2D5016]">{p.commonName ?? p.name}</p>
                  {plantSubLabel(p) && (
                    <p className="text-xs text-[#8FA882]">{plantSubLabel(p)}</p>
                  )}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Diagnose" backHref="/" />

      <div className="px-4 py-4 pb-24 flex flex-col gap-4 max-w-lg mx-auto">

        {!inChatPhase ? (
          /* ── INPUT PHASE ── */
          <>
            {/* Image upload */}
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="relative w-40 h-40 rounded-2xl overflow-hidden border-2 border-dashed border-[#D4E0CC] bg-[#F0F4EC] flex flex-col items-center justify-center gap-2 hover:bg-[#E8F0E0] transition-colors active:scale-95 select-none"
              >
                {photoPreview ? (
                  <img src={photoPreview} alt="Plantebilde" className="w-full h-full object-cover" />
                ) : (
                  <>
                    <Camera size={32} className="text-[#7BAE4F]" />
                    <span className="text-xs text-[#8FA882] text-center px-3">
                      Trykk for å ta bilde av syk plante
                    </span>
                  </>
                )}
                {loading && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <Loader2 size={28} className="text-white animate-spin" />
                  </div>
                )}
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="text-xs text-[#7BAE4F] underline"
              >
                {photoPreview ? 'Bytt bilde fra galleri' : 'Velg fra galleri'}
              </button>
            </div>

            {/* Plant hint */}
            <div className="bg-white rounded-xl border border-[#D4E0CC] p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[#2D5016]">
                  Plante <span className="text-[#8FA882] font-normal">(valgfritt)</span>
                </p>
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={useOwnPlants}
                    onChange={(e) => {
                      setUseOwnPlants(e.target.checked);
                      setHintText('');
                      setHintPlantId('');
                    }}
                    className="w-4 h-4 accent-[#7BAE4F]"
                  />
                  <span className="text-xs text-[#8FA882]">Mine planter</span>
                </label>
              </div>

              {useOwnPlants ? (
                <div ref={pickerRef}>{renderPicker('edit')}</div>
              ) : (
                <>
                  <input
                    type="text"
                    list="plant-name-suggestions"
                    placeholder="Skriv plantenavn…"
                    value={hintText}
                    onChange={(e) => setHintText(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D4E0CC] bg-white text-sm text-[#2D5016] outline-none focus:border-[#7BAE4F] focus:ring-2 focus:ring-[#7BAE4F]/20"
                  />
                  <datalist id="plant-name-suggestions">
                    {distinctNames.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </>
              )}
            </div>

            {/* Extra context for the AI's first assessment */}
            <div className="bg-white rounded-xl border border-[#D4E0CC] p-3 flex flex-col gap-2">
              <p className="text-sm font-medium text-[#2D5016]">
                Ekstra info <span className="text-[#8FA882] font-normal">(valgfritt)</span>
              </p>
              <Textarea
                aria-label="Ekstra info til AI-vurderingen"
                placeholder="F.eks. symptomer du har lagt merke til, når det startet, eller noe du lurer på…"
                value={userContext}
                onChange={(e) => setUserContext(e.target.value)}
                className="min-h-16 resize-none text-sm"
              />
            </div>

            {/* Analyze button */}
            <Button
              type="button"
              onClick={handleAnalyze}
              disabled={!photoFile || loading}
              className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-11 gap-2 w-full font-semibold"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Stethoscope size={16} />}
              {loading ? 'Analyserer…' : 'Analyser'}
            </Button>

            {error && <p className="text-sm text-red-600 text-center">{error}</p>}
          </>
        ) : (
          /* ── CHAT PHASE ── */
          <>
            {/* Compact header: photo + plant + buttons */}
            <div className="bg-white rounded-xl border border-[#D4E0CC] p-3 flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 w-12 h-12 rounded-xl overflow-hidden bg-[#F0F4EC]">
                  {photoPreview && (
                    <img src={photoPreview} alt="Plantebilde" className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#2D5016] truncate">
                    {selectedHintPlant
                      ? (selectedHintPlant.commonName ?? selectedHintPlant.name)
                      : hintText || diagnosis?.plantGuess || 'Ukjent plante'}
                  </p>
                  {selectedHintPlant && plantSubLabel(selectedHintPlant) && (
                    <p className="text-xs text-[#8FA882] truncate">
                      {plantSubLabel(selectedHintPlant)}
                    </p>
                  )}
                  <div className="flex gap-1.5 mt-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => openPicker('edit')}
                      className="flex items-center gap-1 text-xs px-2 py-1 rounded-full border border-[#D4E0CC] bg-white hover:bg-[#F0F4EC] text-[#5A8A3A] hover:text-[#2D5016] transition-colors"
                    >
                      <ArrowLeftRight size={11} /> Bytt plante
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmState({ type: 'reset' })}
                      className="flex items-center gap-1 text-xs px-2 py-1 rounded-full border border-[#D4E0CC] bg-white hover:bg-[#F0F4EC] text-[#8FA882] hover:text-[#2D5016] transition-colors"
                    >
                      <ImagePlus size={11} /> Nytt bilde
                    </button>
                    {selectedHintPlant && (
                      <Link
                        href={`/planter/${selectedHintPlant.id}`}
                        className="flex items-center gap-1 text-xs px-2 py-1 rounded-full border border-[#D4E0CC] bg-white hover:bg-[#F0F4EC] text-[#5A8A3A] hover:text-[#2D5016] transition-colors"
                      >
                        <ExternalLink size={11} /> Se plante
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              {/* Inline plant picker for "Bytt plante" */}
              {pickerMode === 'edit' && (
                <div ref={pickerRef}>{renderPicker('edit')}</div>
              )}
            </div>

            {/* Chat messages */}
            <div className="flex flex-col gap-3">
              {chatMessages.map((msg, i) => {
                if (msg.role === 'ai' && 'diagnosis' in msg) {
                  const d = msg.diagnosis;
                  if (d.healthy) {
                    return (
                      <div key={i} className="rounded-2xl border border-green-200 bg-green-50 overflow-hidden">
                        <div className="px-4 py-3 border-b border-green-200 flex items-center gap-2">
                          <CheckCircle size={18} className="text-green-600 shrink-0" />
                          <div>
                            <p className="text-xs text-green-600 font-medium">{d.plantGuess}</p>
                            <h2 className="text-base font-bold text-green-800">Planten ser frisk ut</h2>
                          </div>
                        </div>
                        {d.summary && (
                          <div className="px-4 py-3">
                            <p className="text-sm text-green-800">{d.summary}</p>
                          </div>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div key={i} className="rounded-2xl border border-[#D4E0CC] bg-white overflow-hidden">
                      <div className="bg-[#F0F4EC] px-4 py-3 border-b border-[#D4E0CC] flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs text-[#8FA882] font-medium">{d.plantGuess}</p>
                          <h2 className="text-base font-bold text-[#2D5016]">{d.diagnosis}</h2>
                        </div>
                        {d.severity && (
                          <span
                            title={SEVERITY_TITLES[d.severity]}
                            className={`text-xs px-2.5 py-1 rounded-full font-semibold shrink-0 ${SEVERITY_STYLES[d.severity]}`}
                          >
                            {SEVERITY_LABELS[d.severity]}
                          </span>
                        )}
                      </div>
                      <div className="px-4 py-3 flex flex-col gap-4">
                        {d.cause && (
                          <div>
                            <p className="text-xs font-semibold text-[#8FA882] uppercase tracking-wide mb-1">Årsak</p>
                            <p className="text-sm text-[#2D5016]">{d.cause}</p>
                          </div>
                        )}
                        {d.treatment && d.treatment.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-[#8FA882] uppercase tracking-wide mb-1">Behandling</p>
                            <ul className="flex flex-col gap-1">
                              {d.treatment.map((step, j) => (
                                <li key={j} className="flex items-start gap-2 text-sm text-[#2D5016]">
                                  <span className="shrink-0 w-5 h-5 rounded-full bg-[#F0F4EC] text-[#7BAE4F] text-xs flex items-center justify-center font-semibold mt-0.5">
                                    {j + 1}
                                  </span>
                                  {step}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {d.prevention && (
                          <div>
                            <p className="text-xs font-semibold text-[#8FA882] uppercase tracking-wide mb-1">Forebygging</p>
                            <p className="text-sm text-[#2D5016]">{d.prevention}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }
                if (msg.role === 'ai') {
                  return (
                    <div key={i} className="self-start max-w-[85%] bg-white border border-[#D4E0CC] rounded-2xl rounded-tl-sm px-3 py-2.5">
                      <SimpleMarkdown text={msg.text} className="text-sm text-[#2D5016]" />
                    </div>
                  );
                }
                return (
                  <div key={i} className="self-end max-w-[85%] bg-[#2D5016] rounded-2xl rounded-tr-sm px-3 py-2.5">
                    <p className="text-sm text-white">{msg.text}</p>
                  </div>
                );
              })}
              {loading && (
                <div className="self-start bg-white border border-[#D4E0CC] rounded-2xl rounded-tl-sm px-3 py-2.5">
                  <Loader2 size={16} className="text-[#8FA882] animate-spin" />
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {error && <p className="text-sm text-red-600 text-center">{error}</p>}

            {/* Chat input */}
            <div className="flex gap-2">
              <textarea
                ref={chatTextareaRef}
                rows={1}
                value={chatInput}
                onChange={(e) => {
                  setChatInput(e.target.value);
                  const el = e.target;
                  el.style.height = 'auto';
                  el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
                }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); } }}
                placeholder="Skriv en oppfølging…"
                disabled={loading}
                className="flex-1 px-3 py-2.5 rounded-lg border border-[#D4E0CC] bg-white text-sm text-[#2D5016] outline-none focus:border-[#7BAE4F] focus:ring-2 focus:ring-[#7BAE4F]/20 disabled:opacity-50 resize-none overflow-y-auto leading-5"
                style={{ minHeight: '2.5rem', maxHeight: '6rem' }}
              />
              <button
                type="button"
                onClick={sendChatMessage}
                disabled={!chatInput.trim() || loading}
                className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#2D5016] text-white hover:bg-[#2D5016]/80 disabled:opacity-40 transition-colors"
              >
                <Send size={16} />
              </button>
            </div>

            {/* Save — only visible when using own plants */}
            {useOwnPlants && (
              !saved ? (
                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    onClick={async () => {
                      const targetId = savedPlantId ?? (hintPlantId || undefined);
                      if (!targetId) { openPicker('save'); return; }
                      const plant = activePlants.find((p) => p.id === targetId);
                      if (!plant || !diagnosis) return;
                      const event: PlantLifecycleEvent = {
                        type: diagnosis?.healthy ? 'friskmeldt' : 'diagnostisert',
                        date: new Date().toISOString().slice(0, 10),
                        datePrecision: 'day',
                        notes: JSON.stringify(diagnosis),
                      };
                      await updatePlant(targetId, {
                        lifecycleHistory: [...(plant.lifecycleHistory ?? []), event],
                      });
                      setSavedPlantId(targetId);
                      setSaved(true);
                    }}
                    className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-11 w-full font-semibold"
                  >
                    Lagre diagnose
                  </Button>
                  {pickerMode === 'save' && (
                    <div ref={pickerRef}>{renderPicker('save')}</div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-4 py-3">
                    <CheckCircle size={18} className="text-green-600 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-green-800">Diagnose lagret</p>
                      {savedPlantId && (() => {
                        const p = activePlants.find((pl) => pl.id === savedPlantId);
                        return p ? (
                          <p className="text-xs text-green-700">{p.commonName ?? p.name}{plantSubLabel(p) ? ` · ${plantSubLabel(p)}` : ''}</p>
                        ) : null;
                      })()}
                    </div>
                  </div>
                  {savedPlantId && (
                    <a
                      href={`/planter/${savedPlantId}/rediger`}
                      className="flex items-center gap-2 bg-[#F0F4EC] border border-[#D4E0CC] rounded-xl px-4 py-3 hover:bg-[#E8F0E0] transition-colors"
                    >
                      <RefreshCw size={16} className="text-[#7BAE4F] shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-[#2D5016]">Oppdater pleieplan?</p>
                        <p className="text-xs text-[#8FA882]">Diagnosen er nå en del av historikken — en ny plan tar den med.</p>
                      </div>
                    </a>
                  )}
                </div>
              )
            )}
          </>
        )}
      </div>

      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handlePhotoChange} className="hidden" />
      <input ref={galleryInputRef} type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />

      {/* Confirm dialog */}
      {confirmState && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/40">
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm shadow-xl flex flex-col gap-3">
            {confirmState.type === 'reset' ? (
              <>
                <p className="text-sm font-semibold text-[#2D5016]">Start på nytt?</p>
                <p className="text-sm text-[#8FA882]">
                  Samtalen og diagnosen slettes. Du kan laste opp et nytt bilde.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-[#2D5016]">Diagnostiser på nytt?</p>
                <p className="text-sm text-[#8FA882]">
                  {confirmState.plantId
                    ? (() => {
                        const p = activePlants.find((pl) => pl.id === confirmState.plantId);
                        const name = p ? (p.commonName ?? p.name) : 'valgt plante';
                        return `Kjør ny diagnose av bildet med ${name} som hint?`;
                      })()
                    : 'Kjør ny diagnose uten plantehint?'}
                </p>
                <p className="text-xs text-[#B0C4A8]">Samtalen nullstilles.</p>
              </>
            )}
            <div className="flex gap-2 mt-1">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="flex-1 h-10 rounded-xl border border-[#D4E0CC] text-sm text-[#8FA882] hover:bg-[#F0F4EC] transition-colors"
              >
                Avbryt
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="flex-1 h-10 rounded-xl bg-[#2D5016] text-white text-sm font-semibold hover:bg-[#2D5016]/80 transition-colors"
              >
                {confirmState.type === 'reset' ? 'Start på nytt' : 'Diagnostiser'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
