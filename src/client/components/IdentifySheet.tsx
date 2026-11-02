import { Camera, Check, ImagePlus, LoaderCircle, ScanSearch, ScanText, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BottomSheet } from '../components';
import { useHandedness } from '../lib/hooks';
import { identify, seedName, seedNotes, SOWING_LABELS, type Confidence, type IdentifyFill, type IdentifyKind, type Lifespan, type PlantId, type SeedPacket } from '../lib/identify';
import { errorText } from '../lib/plantEdit';
import { Toggle } from '../pages/settings/common';

// «Gjenkjenn fra bilde» og «Les frøpose» i skjemaet for ny plante.
// Bildet sendes til serveren (Gemini), og brukeren velger forslaget før skjemaet fylles.

const TITLE: Record<IdentifyKind, string> = { plant: 'Gjenkjenn plante', 'seed-packet': 'Les frøpose' };
const LIFESPAN: Record<Lifespan, string> = { staude: 'Staude (flerårig)', ettårig: 'Ettårig' };
const CONFIDENCE: Record<Confidence, string> = { høy: 'Høy sikkerhet', middels: 'Middels sikkerhet', lav: 'Lav sikkerhet' };

type Job = { kind: IdentifyKind; file: File; url: string };
type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'done'; plant?: PlantId; seed?: SeedPacket };

/** De to knappene øverst i skjemaet. Arket åpnes når et bilde er valgt. */
export function IdentifyButtons({ onApply }: { onApply: (fill: IdentifyFill) => void }) {
  const left = useHandedness() === 'left';
  const [job, setJob] = useState<Job | null>(null);

  const pick = (kind: IdentifyKind) => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) setJob({ kind, file, url: URL.createObjectURL(file) });
  };
  const close = () => {
    if (job) URL.revokeObjectURL(job.url);
    setJob(null);
  };

  // «Ta bilde» ligger nærmest tommelen
  const dir = left ? '' : 'flex-row-reverse';
  return (
    <>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <ScanSearch size={16} aria-hidden /> Gjenkjenn plante fra bilde
          </p>
          <div className={`flex gap-2 ${dir}`}>
            <PhotoButton camera onFile={pick('plant')} />
            <PhotoButton onFile={pick('plant')} />
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <ScanText size={16} aria-hidden /> Les frøpose
          </p>
          <div className={`flex gap-2 ${dir}`}>
            <PhotoButton camera onFile={pick('seed-packet')} />
            <PhotoButton onFile={pick('seed-packet')} />
          </div>
        </div>
      </div>
      {job && (
        <IdentifySheet
          key={job.url}
          job={job}
          onClose={close}
          onRetry={(file) => {
            URL.revokeObjectURL(job.url);
            setJob({ ...job, file, url: URL.createObjectURL(file) });
          }}
          onApply={(fill) => {
            onApply(fill);
            close();
          }}
        />
      )}
    </>
  );
}

/** «Ta bilde» (kamera) eller «Velg bilde» (galleri) */
function PhotoButton({ camera, primary, onFile }: { camera?: boolean; primary?: boolean; onFile: (e: ChangeEvent<HTMLInputElement>) => void }) {
  const Icon = camera ? Camera : ImagePlus;
  const color = primary ? 'bg-primary text-on-primary' : 'bg-accent';
  return (
    <label className={`flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold ${color}`}>
      <Icon size={18} aria-hidden className="shrink-0" /> {camera ? 'Ta bilde' : 'Velg bilde'}
      <input type="file" accept="image/*" {...(camera && { capture: 'environment' as const })} onChange={onFile} className="sr-only" />
    </label>
  );
}

function IdentifySheet({ job, onClose, onRetry, onApply }: { job: Job; onClose: () => void; onRetry: (file: File) => void; onApply: (fill: IdentifyFill) => void }) {
  const retryWith = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onRetry(file);
  };
  const left = useHandedness() === 'left';
  const [state, setState] = useState<State>({ status: 'loading' });
  const [choice, setChoice] = useState(0);
  const [keepPhoto, setKeepPhoto] = useState(true);
  const started = useRef(false);

  useEffect(() => {
    // Ett kall per bilde (StrictMode kjører effekten to ganger i utvikling)
    if (started.current) return;
    started.current = true;
    identify(job.kind, job.file)
      .then((r) => setState({ status: 'done', ...(job.kind === 'plant' ? { plant: r as PlantId } : { seed: r as SeedPacket }) }))
      .catch((err) => setState({ status: 'error', message: errorText(err, 'Klarte ikke å gjenkjenne. Sjekk nettet og prøv igjen.') }));
  }, [job]);

  const photo = keepPhoto ? { file: job.file, first: job.kind === 'plant' } : null;

  function apply() {
    if (state.status !== 'done') return;
    if (state.plant) {
      const p = state.plant;
      const opt = choice === 0 ? p : p.alternatives[choice - 1];
      // Notatene gjelder hovedforslaget
      onApply({ name: opt.name, commonName: opt.name, latinName: opt.latinName, lifespan: opt.lifespan, notes: choice === 0 ? p.notes : null, photo });
    } else if (state.seed) {
      const s = state.seed;
      onApply({ name: seedName(s), commonName: s.name, latinName: s.latinName, lifespan: s.lifespan, notes: seedNotes(s), photo });
    }
  }

  const row = `mt-4 flex gap-2 ${left ? 'flex-row-reverse' : ''}`;
  const confidence = state.status === 'done' ? (state.plant ?? state.seed)!.confidence : null;

  return (
    <BottomSheet title={TITLE[job.kind]} onClose={onClose}>
      <div className="flex items-center gap-3">
        <img src={job.url} alt="" className="size-16 shrink-0 rounded-2xl bg-muted object-cover" />
        <h2 className="min-w-0 flex-1 text-lg font-semibold">{TITLE[job.kind]}</h2>
      </div>

      {state.status === 'loading' && (
        <p className="mt-4 flex items-center gap-2 text-sm text-subtle" role="status">
          <LoaderCircle size={18} aria-hidden className="animate-spin" />
          {job.kind === 'plant' ? 'Ser på bildet …' : 'Leser frøposen …'}
        </p>
      )}

      {state.status === 'error' && (
        <>
          <p role="alert" className="mt-4 rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
            {state.message}
          </p>
          <div className={row}>
            <button type="button" onClick={onClose} className="min-h-12 shrink-0 rounded-full bg-muted px-4 font-medium">
              Lukk
            </button>
            <PhotoButton camera primary onFile={retryWith} />
            <PhotoButton primary onFile={retryWith} />
          </div>
        </>
      )}

      {state.status === 'done' && (
        <>
          {confidence === 'lav' && (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
              <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
              <span>
                {job.kind === 'plant'
                  ? 'Usikker gjenkjenning. Sjekk navnet, eller velg et av alternativene, før du lagrer.'
                  : 'Teksten på posen var vanskelig å lese. Sjekk navn og såtips før du lagrer.'}
              </span>
            </p>
          )}

          {state.plant && <PlantResult result={state.plant} choice={choice} onChoose={setChoice} />}
          {state.seed && <SeedResult result={state.seed} />}

          <div className="mt-3">
            <Toggle label="Legg bildet til plantens bilder" hint={keepPhoto ? 'Du kan fjerne det i skjemaet.' : undefined} checked={keepPhoto} onChange={setKeepPhoto} />
          </div>
          <div className={row}>
            <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
              Avbryt
            </button>
            <button type="button" onClick={apply} className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary">
              Bruk dette
            </button>
          </div>
        </>
      )}
    </BottomSheet>
  );
}

const meta = (latin: string | null, lifespan: Lifespan | null) => (
  <span className="block text-sm text-subtle">
    {latin && <i>{latin}</i>}
    {latin && lifespan && ' · '}
    {lifespan && LIFESPAN[lifespan]}
  </span>
);

function PlantResult({ result, choice, onChoose }: { result: PlantId; choice: number; onChoose: (i: number) => void }) {
  const left = useHandedness() === 'left';
  const options = [{ ...result, why: null as string | null }, ...result.alternatives];
  return (
    <div className="mt-4 space-y-3">
      <div role="radiogroup" aria-label="Velg plante" className="space-y-2">
        {options.map((o, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={choice === i}
            onClick={() => onChoose(i)}
            className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left ${choice === i ? 'bg-accent' : 'bg-bg'} ${left ? 'flex-row-reverse' : ''}`}
          >
            <span className="min-w-0 flex-1">
              {i === 0 && <span className="block text-xs font-medium text-subtle">Forslag · {CONFIDENCE[result.confidence]}</span>}
              {i === 1 && <span className="block text-xs font-medium text-subtle">Kan også være</span>}
              <span className="block font-semibold">{o.name}</span>
              {meta(o.latinName, o.lifespan)}
              {o.why && <span className="mt-0.5 block text-sm">{o.why}</span>}
            </span>
            <span
              aria-hidden
              className={`mt-1 flex size-6 shrink-0 items-center justify-center rounded-full ${choice === i ? 'bg-primary text-on-primary' : 'border-2 border-muted'}`}
            >
              {choice === i && <Check size={14} />}
            </span>
          </button>
        ))}
      </div>
      {result.notes && choice === 0 && <p className="text-sm">{result.notes}</p>}
    </div>
  );
}

function SeedResult({ result }: { result: SeedPacket }) {
  const tips = SOWING_LABELS.filter(([k]) => result.sowingInfo[k]);
  return (
    <div className="mt-4 space-y-3">
      <div className="rounded-2xl bg-bg p-3">
        <span className="block text-xs font-medium text-subtle">{CONFIDENCE[result.confidence]}</span>
        <span className="block font-semibold">
          {seedName(result)}
        </span>
        {meta(result.latinName, result.lifespan)}
      </div>
      {tips.length > 0 && (
        <dl className="space-y-2 text-sm">
          {tips.map(([k, label]) => (
            <div key={k}>
              <dt className="font-medium">{label}</dt>
              <dd>{result.sowingInfo[k]}</dd>
            </div>
          ))}
        </dl>
      )}
      {result.notes && <p className="text-sm">{result.notes}</p>}
      <p className="text-xs text-subtle">Såtipsene legges i notatene.</p>
    </div>
  );
}
