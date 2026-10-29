import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, Check, HeartPulse, ImagePlus, SendHorizontal, Stethoscope, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  analyze,
  askFollowUp,
  discardDiagnosis,
  MAX_CHAT,
  MAX_FILES,
  saveDiagnosis,
  type ChatMessage,
  type DiagnosisResult,
  type Severity,
} from '../lib/diagnose';
import { useHandedness } from '../lib/hooks';
import { errorText } from '../lib/plantEdit';
import { usePlant } from '../lib/plants';

const severityStyle: Record<Severity, string> = {
  mild: 'bg-accent text-primary',
  moderat: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  alvorlig: 'bg-alert-bg text-alert font-semibold',
};
const severityLabel: Record<Severity, string> = { mild: 'Mild', moderat: 'Moderat', alvorlig: 'Alvorlig' };

type Picked = { file: File; url: string };

export function DiagnosePage() {
  const { id = '' } = useParams();
  const plant = usePlant(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const left = useHandedness() === 'left';

  const [picked, setPicked] = useState<Picked[]>([]);
  const [description, setDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnoseId, setDiagnoseId] = useState<string | null>(null);
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ photos: number; expired: boolean } | null>(null);

  // Ulagrede bilder slettes på serveren når siden forlates (ellers ryddes de etter et døgn)
  const pending = useRef<string | null>(null);
  pending.current = saved ? null : diagnoseId;
  useEffect(() => () => void (pending.current && discardDiagnosis(id, pending.current)), [id]);
  const urls = useRef<string[]>([]);
  urls.current = picked.map((p) => p.url);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(`/planter/${id}`));

  function addFiles(files: File[]) {
    setError(null);
    const room = MAX_FILES - picked.length;
    if (files.length > room) setError(`Maks ${MAX_FILES} bilder.`);
    setPicked((list) => [...list, ...files.slice(0, Math.max(room, 0)).map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  }

  async function run() {
    setAnalyzing(true);
    setError(null);
    try {
      const r = await analyze(id, picked.map((p) => p.file), description.trim());
      setDiagnoseId(r.diagnoseId);
      setResult(r.result);
      setMessages([]);
      setSaved(null);
    } catch (err) {
      setError(errorText(err, 'Analysen feilet. Prøv igjen.'));
    } finally {
      setAnalyzing(false);
    }
  }

  function restart() {
    if (diagnoseId && !saved) discardDiagnosis(id, diagnoseId);
    setDiagnoseId(null);
    setResult(null);
    setMessages([]);
    setSaved(null);
    setError(null);
  }

  async function save() {
    if (!result) return;
    setSaving(true);
    setError(null);
    try {
      const r = await saveDiagnosis(id, { diagnoseId, description: description.trim(), result, messages });
      setSaved({ photos: r.photos, expired: r.imagesExpired });
      await Promise.all([qc.invalidateQueries({ queryKey: ['plants'] }), qc.invalidateQueries({ queryKey: ['tasks'] })]);
    } catch (err) {
      setError(errorText(err, 'Kunne ikke lagre diagnosen. Prøv igjen.'));
    } finally {
      setSaving(false);
    }
  }

  const name = plant.data?.plant.name;

  return (
    <section className="space-y-4">
      <button onClick={back} className="-ml-2 flex min-h-11 max-w-full items-center gap-1 rounded-full pr-4 pl-2 font-medium">
        <ArrowLeft size={20} aria-hidden className="shrink-0" />
        <span className="truncate">{name ?? 'Planten'}</span>
      </button>
      <h1 className="flex items-center gap-2 text-3xl font-bold">
        <Stethoscope size={28} aria-hidden className="shrink-0" />
        Diagnose
      </h1>
      {plant.isError && <p className="rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">Fant ikke planten.</p>}

      {!result ? (
        <div className="space-y-4 rounded-3xl bg-surface p-4">
          <p className="text-sm text-subtle">
            Ta 1–3 bilder av det som ser galt ut, gjerne ett av hele planten og ett nærbilde. AI-en får også vite hvor planten står og hva som er logget de siste ukene.
          </p>
          {picked.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {picked.map((p, i) => (
                <li key={p.url} className="relative">
                  <img src={p.url} alt={`Bilde ${i + 1}`} className="aspect-square w-full rounded-2xl bg-muted object-cover" />
                  <button
                    onClick={() => {
                      URL.revokeObjectURL(p.url);
                      setPicked((list) => list.filter((x) => x !== p));
                    }}
                    disabled={analyzing}
                    aria-label={`Fjern bilde ${i + 1}`}
                    className="absolute top-1 right-1 flex size-9 items-center justify-center rounded-full bg-black/60 text-white"
                  >
                    <X size={18} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {picked.length < MAX_FILES && <PhotoButtons onFiles={addFiles} disabled={analyzing} />}
          <label className="block text-sm font-medium">
            Hva ser du?
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Gule blader nederst, brune flekker på de nye bladene …"
              className="mt-1 w-full resize-none rounded-2xl bg-bg px-3 py-2 text-base font-normal"
            />
          </label>
          {error && <ErrorBox>{error}</ErrorBox>}
          <button
            onClick={run}
            disabled={analyzing || picked.length === 0}
            className="min-h-12 w-full rounded-full bg-primary font-semibold text-on-primary disabled:opacity-60"
          >
            {analyzing ? 'Analyserer …' : 'Analyser'}
          </button>
          {analyzing && <p className="text-sm text-subtle" role="status">Dette tar vanligvis 5–20 sekunder.</p>}
        </div>
      ) : (
        <>
          <ResultCard result={result} />

          <Chat
            plantId={id}
            followUp={{ diagnoseId, description: description.trim(), result }}
            messages={messages}
            setMessages={setMessages}
            locked={!!saved}
          />

          {error && <ErrorBox>{error}</ErrorBox>}
          {saved ? (
            <div className="space-y-3 rounded-3xl bg-accent p-4 text-sm" role="status">
              <p className="flex items-center gap-2 font-semibold">
                <Check size={18} aria-hidden /> Lagret i loggen som «Diagnostisert»
              </p>
              {saved.photos > 0 && <p>{saved.photos === 1 ? 'Bildet' : `De ${saved.photos} bildene`} ligger nå i plantens bildegalleri.</p>}
              {saved.expired && <p>Bildene var slettet fra serveren (eldre enn et døgn), så bare teksten ble lagret.</p>}
              <div className={`flex ${left ? '' : 'justify-end'}`}>
                <Link to={`/planter/${id}`} className="flex min-h-11 items-center rounded-full bg-primary px-5 font-semibold text-on-primary">
                  Til planten
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className={`flex gap-2 ${left ? 'flex-row-reverse' : ''}`}>
                <button onClick={restart} disabled={saving} className="min-h-12 flex-1 rounded-full bg-muted font-medium">
                  Ny analyse
                </button>
                <button onClick={save} disabled={saving} className="min-h-12 flex-[2] rounded-full bg-primary font-semibold text-on-primary disabled:opacity-60">
                  {saving ? 'Lagrer …' : 'Lagre i loggen'}
                </button>
              </div>
              <p className="text-xs text-subtle">
                Lagres som «Diagnostisert» med bildene{messages.length > 0 ? ' og et kort sammendrag av samtalen' : ''}.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** «Ta bilde» åpner kameraet på mobil, nærmest tommelen; «Velg bilde» åpner galleriet */
function PhotoButtons({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled: boolean }) {
  const left = useHandedness() === 'left';
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (files.length) onFiles(files);
  };
  const btn = `flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-muted px-3 text-sm font-medium whitespace-nowrap ${disabled ? 'pointer-events-none opacity-60' : ''}`;
  return (
    <div className={`flex gap-2 ${left ? '' : 'flex-row-reverse'}`}>
      <label className={btn}>
        <Camera size={18} aria-hidden /> Ta bilde
        <input type="file" accept="image/*" capture="environment" onChange={pick} className="sr-only" />
      </label>
      <label className={btn}>
        <ImagePlus size={18} aria-hidden /> Velg bilde
        <input type="file" accept="image/*" multiple onChange={pick} className="sr-only" />
      </label>
    </div>
  );
}

function ResultCard({ result: r }: { result: DiagnosisResult }) {
  return (
    <div className="space-y-3 rounded-3xl bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        {r.healthy ? (
          <span className="flex items-center gap-1 rounded-full bg-accent px-3 py-0.5 text-sm font-semibold">
            <HeartPulse size={16} aria-hidden /> Ser frisk ut
          </span>
        ) : (
          <span className="rounded-full bg-alert-bg px-3 py-0.5 text-sm font-semibold text-alert">Trenger hjelp</span>
        )}
        {r.severity && <span className={`rounded-full px-3 py-0.5 text-sm ${severityStyle[r.severity]}`}>{severityLabel[r.severity]}</span>}
      </div>
      {!r.healthy && <h2 className="text-xl font-bold break-words">{r.diagnosis}</h2>}
      {r.plantGuess && <p className="text-sm text-subtle">AI-en ser: {r.plantGuess}</p>}
      {r.summary && <p>{r.summary}</p>}
      {r.cause && <Section title="Årsak">{r.cause}</Section>}
      {r.treatment.length > 0 && (
        <Section title="Behandling">
          <ol className="list-decimal space-y-1 pl-5">
            {r.treatment.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        </Section>
      )}
      {r.prevention && <Section title="Forebygging">{r.prevention}</Section>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-subtle uppercase">{title}</h3>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-2xl bg-alert-bg px-3 py-2 text-sm text-alert">
      {children}
    </p>
  );
}

type ChatProps = {
  plantId: string;
  followUp: { diagnoseId: string | null; description: string; result: DiagnosisResult };
  messages: ChatMessage[];
  setMessages: (m: ChatMessage[]) => void;
  locked: boolean;
};

/** Oppfølgingsspørsmål. Klienten holder samtalen og sender hele historikken hver gang. */
function Chat({ plantId, followUp, messages, setMessages, locked }: ChatProps) {
  const left = useHandedness() === 'left';
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const full = messages.length >= MAX_CHAT - 1;

  useEffect(() => {
    if (messages.length || busy) end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy]);

  async function send(e: { preventDefault: () => void }) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy || full) return;
    const next: ChatMessage[] = [...messages, { role: 'user', text }];
    setMessages(next);
    setInput('');
    setBusy(true);
    setError(null);
    try {
      const { reply } = await askFollowUp(plantId, { ...followUp, messages: next });
      setMessages([...next, { role: 'model', text: reply }]);
    } catch (err) {
      // Spørsmålet legges tilbake i feltet så det kan sendes på nytt
      setMessages(messages);
      setInput(text);
      setError(errorText(err, 'Fikk ikke svar. Prøv igjen.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <h2 className="font-semibold">Spør om planten</h2>
      {messages.length === 0 && !locked && (
        <p className="text-sm text-subtle">F.eks. «Bør jeg ompotte nå?» eller «Kan jeg fortsatt gjødsle?». AI-en husker diagnosen og plantens logg.</p>
      )}
      {messages.length > 0 && (
        <ol className="space-y-2" aria-live="polite">
          {messages.map((m, i) => (
            <li key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <p
                className={`max-w-[85%] rounded-3xl px-4 py-2 break-words whitespace-pre-line ${
                  m.role === 'user' ? 'rounded-br-md bg-primary text-on-primary' : 'rounded-bl-md bg-surface'
                }`}
              >
                <span className="sr-only">{m.role === 'user' ? 'Du: ' : 'AI: '}</span>
                {m.text}
              </p>
            </li>
          ))}
          {busy && (
            <li className="flex justify-start">
              <p className="rounded-3xl rounded-bl-md bg-surface px-4 py-2 text-subtle" role="status">
                Skriver …
              </p>
            </li>
          )}
        </ol>
      )}
      <div ref={end} />
      {error && <ErrorBox>{error}</ErrorBox>}
      {full && <p className="text-sm text-subtle">Samtalen er full. Lagre i loggen, eller start en ny analyse.</p>}
      {!locked && !full && (
        // Fast over bunnmenyen, Send på tommelsiden
        <form onSubmit={send} className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 -mx-4 bg-bg/95 px-4 py-2 backdrop-blur">
          <div className={`flex items-end gap-2 ${left ? 'flex-row-reverse' : ''}`}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                // Enter sender på tastatur med fysisk Enter; Shift+Enter gir ny linje
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e);
              }}
              maxLength={2000}
              rows={1}
              placeholder="Skriv et spørsmål …"
              aria-label="Spørsmål til AI-en"
              className="max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-3xl bg-surface px-4 py-3 text-base [field-sizing:content]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send"
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary disabled:opacity-60"
            >
              <SendHorizontal size={20} aria-hidden />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
