import { Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useHandedness } from '../lib/hooks';
import { frameStats, LIGHT_LEVELS, lightCategory, luxFromExposure, luxFromLuma, roundLux, scalePosition, seasonField, type LightLevel } from '../../shared/light';

// Lysmåler i sonens skjema: bakkameraet måler lysstyrken i midten av bildet i ca. 2 sekunder.
// Med låst eksponering (lukkertid og ISO kan leses) blir anslaget bedre; ellers er det svært grovt.

export type LightReading = { lightLevel: LightLevel; lux: number; field: 'luxSummer' | 'luxWinter'; method: 'exposure' | 'luma' };

const LABEL: Record<LightLevel, string> = { mørkt: 'Mørkt', skygge: 'Skygge', indirekte: 'Indirekte lys', sol: 'Direkte sol' };
const RANGE: Record<LightLevel, string> = { mørkt: 'under 500 lux', skygge: '500–2 500 lux', indirekte: '2 500–10 000 lux', sol: 'over 10 000 lux' };
const MEASURE_MS = 2000;
const SAMPLE = 64;

// Ikke med i TypeScripts DOM-typer ennå (Media Capture Image)
type ExposureCaps = { exposureMode?: string[]; exposureTime?: { min: number; max: number }; iso?: { min: number; max: number } };
type ExposureSettings = { exposureMode?: string; exposureTime?: number; iso?: number };

type Result = { lux: number; level: LightLevel; method: 'exposure' | 'luma'; clipped: boolean };
type State =
  | { status: 'starting' }
  | { status: 'ready' }
  | { status: 'measuring' }
  | { status: 'result'; result: Result }
  | { status: 'error'; message: string };

const nb = new Intl.NumberFormat('nb-NO');

function cameraError(err: unknown) {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Appen fikk ikke bruke kameraet. Gi tilgang til kamera for siden i nettleserens innstillinger, og prøv igjen.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Fant ikke noe kamera på denne enheten.';
  if (name === 'NotReadableError') return 'Kameraet er i bruk av en annen app. Lukk den og prøv igjen.';
  return 'Klarte ikke å starte kameraet.';
}

export function LightMeter({ onUse, onClose }: { onUse: (r: LightReading) => void; onClose: () => void }) {
  const left = useHandedness() === 'left';
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<State>({ status: 'starting' });

  useEffect(() => {
    let cancelled = false;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setState({ status: 'error', message: 'Kameraet er bare tilgjengelig når appen åpnes over HTTPS (eller på localhost). Velg lys i lista i stedet.' });
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
      .then(async (stream) => {
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play().catch(() => {});
        setState({ status: 'ready' });
      })
      .catch((err) => !cancelled && setState({ status: 'error', message: cameraError(err) }));
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  async function measure() {
    const video = videoRef.current;
    const track = streamRef.current?.getVideoTracks()[0];
    if (!video || !track) return;
    setState({ status: 'measuring' });

    // Lås eksponeringen der kameraet har landet, så den ikke endrer seg mens vi måler
    const caps = (track.getCapabilities?.() ?? {}) as ExposureCaps;
    let settings = track.getSettings() as ExposureSettings;
    let locked = false;
    if (caps.exposureMode?.includes('manual') && settings.exposureTime && settings.iso) {
      try {
        await track.applyConstraints({ advanced: [{ exposureMode: 'manual', exposureTime: settings.exposureTime, iso: settings.iso } as MediaTrackConstraintSet] });
        locked = true;
        settings = track.getSettings() as ExposureSettings;
      } catch {
        /* går over til ren lysstyrke */
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE;
    canvas.height = SAMPLE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const samples: ReturnType<typeof frameStats>[] = [];
    const start = performance.now();
    while (performance.now() - start < MEASURE_MS) {
      await new Promise((r) => setTimeout(r, 100));
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) continue;
      // Midtfeltet: halve bredden og høyden
      ctx.drawImage(video, w / 4, h / 4, w / 2, h / 2, 0, 0, SAMPLE, SAMPLE);
      samples.push(frameStats(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data));
    }
    if (locked) await track.applyConstraints({ advanced: [{ exposureMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
    if (!samples.length || !streamRef.current) {
      if (streamRef.current) setState({ status: 'error', message: 'Fikk ikke bilde fra kameraet. Prøv igjen.' });
      return;
    }

    const avg = (k: keyof (typeof samples)[number]) => samples.reduce((s, x) => s + x[k], 0) / samples.length;
    const linear = avg('linear');
    // exposureTime oppgis i enheter på 100 µs
    const fromExposure = locked && settings.exposureTime && settings.iso ? luxFromExposure({ linear, exposureTimeS: settings.exposureTime / 10_000, iso: settings.iso }) : null;
    const lux = fromExposure ?? luxFromLuma(avg('luma'));
    setState({ status: 'result', result: { lux: roundLux(lux), level: lightCategory(lux), method: fromExposure ? 'exposure' : 'luma', clipped: avg('clipped') > 0.3 } });
  }

  const row = `mt-4 flex gap-2 ${left ? 'flex-row-reverse' : ''}`;
  const field = seasonField(new Date().getMonth() + 1);
  const seasonText = field === 'luxSummer' ? 'Lux sommer' : 'Lux vinter';

  if (state.status === 'error') {
    return (
      <div>
        <h3 className="font-semibold">Mål lys</h3>
        <p role="alert" className="mt-2 rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
          {state.message}
        </p>
        <div className={row}>
          <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
            Tilbake
          </button>
        </div>
      </div>
    );
  }

  const result = state.status === 'result' ? state.result : null;
  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Mål lys</h3>
      {!result && (
        <p className="text-sm">Hold telefonen der planten står, med bakkameraet mot vinduet eller lyskilden. Mål helst midt på dagen.</p>
      )}
      <div className={`relative overflow-hidden rounded-2xl bg-black ${result ? 'hidden' : ''}`}>
        <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full object-cover" />
        {/* Feltet som måles */}
        <div aria-hidden className="absolute inset-1/4 rounded-xl border-2 border-white/80" />
        {state.status === 'starting' && <p className="absolute inset-0 flex items-center justify-center text-sm text-white">Starter kameraet …</p>}
      </div>

      {result && (
        <>
          <div className="flex items-start gap-3 rounded-2xl bg-bg p-3">
            <Sun size={22} aria-hidden className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{LABEL[result.level]}</p>
              <p className="text-sm">
                Ca. {nb.format(result.lux)} lux ({RANGE[result.level]})
              </p>
            </div>
          </div>
          <Scale lux={result.lux} />
          <p className="text-xs text-subtle">
            {result.method === 'exposure'
              ? 'Anslaget bygger på kameraets lukkertid og ISO. Det er grovt, men nok til å velge kategori.'
              : 'Grovt anslag: kameraet justerer eksponeringen selv, så bare lysstyrken i bildet er brukt. Kategorien er viktigere enn tallet.'}
            {result.clipped && ' Mye av bildet var hvitt, så lyset kan være sterkere.'}
          </p>
          <p className="text-sm">
            «Lagre måling» legger målingen i loggen for sonen og setter Lys og {seasonText} til typisk verdi av målingene i denne sesongen.
          </p>
        </>
      )}

      <div className={row}>
        <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
          Avbryt
        </button>
        {result ? (
          <>
            <button type="button" onClick={() => setState({ status: 'ready' })} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
              Mål igjen
            </button>
            <button
              type="button"
              onClick={() => onUse({ lightLevel: result.level, lux: result.lux, field, method: result.method })}
              className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary"
            >
              Lagre måling
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={measure}
            disabled={state.status !== 'ready'}
            className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-60"
          >
            {state.status === 'measuring' ? 'Måler …' : 'Mål nå'}
          </button>
        )}
      </div>
    </div>
  );
}

/** Fire like store felt (logaritmisk), med en markør der målingen havnet */
function Scale({ lux }: { lux: number }) {
  const level = lightCategory(lux);
  return (
    <div aria-hidden>
      <div className="relative">
        <div className="flex h-3 overflow-hidden rounded-full">
          {LIGHT_LEVELS.map((l, i) => (
            <div key={l} className="flex-1 bg-primary" style={{ opacity: 0.2 + i * 0.25 }} />
          ))}
        </div>
        <div className="absolute -top-1 h-5 w-1.5 -translate-x-1/2 rounded-full bg-alert ring-2 ring-surface" style={{ left: `${scalePosition(lux) * 100}%` }} />
      </div>
      <div className="mt-1 flex text-xs">
        {LIGHT_LEVELS.map((l) => (
          <span key={l} className={`flex-1 ${l === level ? 'font-semibold' : 'text-subtle'}`}>
            {LABEL[l]}
          </span>
        ))}
      </div>
    </div>
  );
}
