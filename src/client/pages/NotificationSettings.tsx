import { Bell, Send } from 'lucide-react';
import { HandedRow } from '../components';
import { useSettings, useUpdateSettings } from '../lib/hooks';
import { pushSupported, useDisablePush, useEnablePush, usePushSubscription, useTestPush } from '../lib/push';

/** Seksjonen «Varsler» i innstillingene: på/av for denne enheten, tidspunkt og testvarsel */
export function NotificationSettings() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const subscription = usePushSubscription();
  const enable = useEnablePush();
  const disable = useDisablePush();
  const test = useTestPush();

  const subscribed = subscription.data?.subscribed ?? false;
  const denied = subscription.data?.permission === 'denied';
  const busy = enable.isPending || disable.isPending || subscription.isPending;
  const error = enable.error ?? disable.error ?? test.error;

  return (
    <div className="space-y-3 rounded-3xl bg-surface p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Bell size={18} aria-hidden /> Varsler
      </h2>
      <p className="text-sm text-subtle">
        Ett samlet varsel om dagen med det som skal gjøres, med knappene «Vannet ✓» og «Utsett». Varsler krever HTTPS, og på
        Android at appen er installert (Chrome-menyen → Legg til på startskjermen).
      </p>

      {!pushSupported ? (
        <p className="text-sm">Denne nettleseren støtter ikke varsler. Installer appen og åpne den derfra.</p>
      ) : (
        <>
          <HandedRow
            actions={
              <button
                role="switch"
                aria-checked={subscribed}
                aria-label="Varsler på denne enheten"
                disabled={busy}
                onClick={() => (subscribed ? disable.mutate() : enable.mutate())}
                className={`relative h-8 w-14 rounded-full transition-colors disabled:opacity-50 ${subscribed ? 'bg-primary' : 'bg-muted'}`}
              >
                <span
                  className={`absolute top-1 size-6 rounded-full transition-all ${subscribed ? 'left-7 bg-on-primary' : 'left-1 bg-surface'}`}
                />
              </button>
            }
          >
            <p className="font-medium">På denne enheten</p>
            <p className="text-sm text-subtle">{denied ? 'Blokkert i nettleseren' : subscribed ? 'På' : 'Av'}</p>
          </HandedRow>

          <HandedRow
            actions={
              <input
                type="time"
                aria-label="Tidspunkt for varsel"
                value={settings.data?.notifyTime ?? '08:00'}
                onChange={(e) => e.target.value && update.mutate({ notifyTime: e.target.value })}
                className="rounded-full bg-muted px-4 py-2 text-sm"
              />
            }
          >
            <p className="font-medium">Tidspunkt</p>
            <p className="text-sm text-subtle">Bare hvis noe skal gjøres</p>
          </HandedRow>

          {subscribed && (
            <HandedRow
              actions={
                <button
                  onClick={() => test.mutate()}
                  disabled={test.isPending}
                  className="flex items-center gap-1 rounded-full bg-muted px-4 py-2 text-sm disabled:opacity-50"
                >
                  <Send size={16} aria-hidden /> Send testvarsel
                </button>
              }
            >
              <p className="text-sm text-subtle">
                {test.isSuccess ? `Sendt til ${test.data.sent} ${test.data.sent === 1 ? 'enhet' : 'enheter'}` : 'Viser dagens varsel nå'}
              </p>
            </HandedRow>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-alert-bg p-3 text-sm text-alert">
          {errorText(error)}
        </p>
      )}
    </div>
  );
}

function errorText(err: Error) {
  // ApiError har JSON-teksten fra serveren som melding
  try {
    const parsed = JSON.parse(err.message) as { error?: unknown };
    if (typeof parsed.error === 'string') return parsed.error;
  } catch {}
  return err.message || 'Noe gikk galt';
}
