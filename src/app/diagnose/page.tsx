'use client';

import { useState, useRef } from 'react';
import { Camera, Loader2, Stethoscope, CheckCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { callGeminiWithImage } from '@/lib/gemini/client';
import { buildDiagnosePrompt } from '@/lib/gemini/prompts';
import { parseGeminiJSON, GeminiDiagnoseResponse } from '@/lib/gemini/types';
import { formatNorwegianDate } from '@/lib/utils/dates';

const SEVERITY_STYLES: Record<GeminiDiagnoseResponse['severity'], string> = {
  mild: 'bg-green-100 text-green-700',
  moderat: 'bg-amber-100 text-amber-700',
  alvorlig: 'bg-red-100 text-red-700',
};

const SEVERITY_LABELS: Record<GeminiDiagnoseResponse['severity'], string> = {
  mild: 'Mild',
  moderat: 'Moderat',
  alvorlig: 'Alvorlig',
};

export default function DiagnosePage() {
  const plants = usePlantsStore((s) => s.plants);
  const { settings } = useSettingsStore();

  const [photoFile, setPhotoFile] = useState<File | undefined>();
  const [photoPreview, setPhotoPreview] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [result, setResult] = useState<GeminiDiagnoseResponse | undefined>();
  const [selectedPlantId, setSelectedPlantId] = useState<string | null | undefined>(undefined);
  const [confirmed, setConfirmed] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setResult(undefined);
    setSelectedPlantId(undefined);
    setConfirmed(false);
    setError(undefined);
  }

  async function handleAnalyze() {
    if (!photoFile) return;
    setLoading(true);
    setError(undefined);
    setResult(undefined);
    setSelectedPlantId(undefined);
    setConfirmed(false);
    try {
      const prompt = buildDiagnosePrompt(
        formatNorwegianDate(new Date()),
        settings.city
      );
      const text = await callGeminiWithImage(prompt, photoFile, settings.geminiModel);
      const diagnosis = parseGeminiJSON<GeminiDiagnoseResponse>(text);
      setResult(diagnosis);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Noe gikk galt. Prøv igjen.');
    } finally {
      setLoading(false);
    }
  }

  const matchingPlants = result
    ? plants.filter((p) => {
        const guess = result.plantGuess.toLowerCase();
        return (
          p.name.toLowerCase().includes(guess) ||
          (p.commonName ?? '').toLowerCase().includes(guess) ||
          guess.includes(p.name.toLowerCase()) ||
          guess.includes((p.commonName ?? '').toLowerCase())
        );
      })
    : [];

  function handlePlantChoice(plantId: string | null) {
    setSelectedPlantId(plantId);
    setConfirmed(true);
    // TODO: Loggfør i lifecycleHistory når dette er på plass (ref TODO.md steg 5)
  }

  return (
    <>
      <PageHeader title="Diagnose" backHref="/" />

      <div className="px-4 py-4 pb-24 flex flex-col gap-4 max-w-lg mx-auto">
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
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoChange}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
            className="hidden"
          />
        </div>

        {/* Analyze button */}
        <Button
          type="button"
          onClick={handleAnalyze}
          disabled={!photoFile || loading}
          className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-11 gap-2 w-full font-semibold"
        >
          {loading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Stethoscope size={16} />
          )}
          {loading ? 'Analyserer…' : 'Analyser'}
        </Button>

        {/* Error */}
        {error && (
          <p className="text-sm text-red-600 text-center">{error}</p>
        )}

        {/* Result card */}
        {result && (
          <div className="rounded-2xl border border-[#D4E0CC] bg-white overflow-hidden">
            {/* Header */}
            <div className="bg-[#F0F4EC] px-4 py-3 border-b border-[#D4E0CC] flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[#8FA882] font-medium">{result.plantGuess}</p>
                <h2 className="text-base font-bold text-[#2D5016]">{result.diagnosis}</h2>
              </div>
              <span
                className={`text-xs px-2.5 py-1 rounded-full font-semibold shrink-0 ${SEVERITY_STYLES[result.severity]}`}
              >
                {SEVERITY_LABELS[result.severity]}
              </span>
            </div>

            <div className="px-4 py-3 flex flex-col gap-4">
              {/* Cause */}
              <div>
                <p className="text-xs font-semibold text-[#8FA882] uppercase tracking-wide mb-1">
                  Årsak
                </p>
                <p className="text-sm text-[#2D5016]">{result.cause}</p>
              </div>

              {/* Treatment */}
              <div>
                <p className="text-xs font-semibold text-[#8FA882] uppercase tracking-wide mb-1">
                  Behandling
                </p>
                <ul className="flex flex-col gap-1">
                  {result.treatment.map((step, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-[#2D5016]">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-[#F0F4EC] text-[#7BAE4F] text-xs flex items-center justify-center font-semibold mt-0.5">
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Prevention */}
              <div>
                <p className="text-xs font-semibold text-[#8FA882] uppercase tracking-wide mb-1">
                  Forebygging
                </p>
                <p className="text-sm text-[#2D5016]">{result.prevention}</p>
              </div>
            </div>

            {/* Plant matching */}
            {!confirmed && (
              <div className="border-t border-[#D4E0CC] px-4 py-3 bg-[#F0F4EC]">
                <p className="text-sm font-medium text-[#2D5016] mb-2">
                  Er dette {result.plantGuess}?
                </p>
                <div className="flex flex-col gap-2">
                  {matchingPlants.map((plant) => (
                    <button
                      key={plant.id}
                      type="button"
                      onClick={() => handlePlantChoice(plant.id)}
                      className="w-full text-left px-3 py-2 rounded-xl bg-white border border-[#D4E0CC] text-sm font-medium text-[#2D5016] hover:bg-[#E8F0E0] transition-colors"
                    >
                      {plant.commonName ?? plant.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handlePlantChoice(null)}
                    className="w-full text-left px-3 py-2 rounded-xl bg-white border border-[#D4E0CC] text-sm text-[#8FA882] hover:bg-[#E8F0E0] transition-colors"
                  >
                    {matchingPlants.length > 0 ? 'Ingen plante i samlingen' : 'Ingen plante i samlingen'}
                  </button>
                </div>
              </div>
            )}

            {/* Confirmation */}
            {confirmed && (
              <div className="border-t border-[#D4E0CC] px-4 py-3 bg-[#F0F4EC] flex items-center gap-2">
                <CheckCircle size={18} className="text-green-600 shrink-0" />
                <p className="text-sm text-[#2D5016]">Diagnose registrert</p>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
