import { ThermometerSun } from 'lucide-react';
import type { HeatPlace } from '../lib/tasks';

const deg = (n: number) => `${n.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} °C`;
const plants = (n: number) => `${n} ${n === 1 ? 'plante' : 'planter'}`;

/** Øverst på I dag: hetebølge eller varmere enn vanlig per sted (målt), og at vanningen går oftere */
export function HeatBanner({ heat }: { heat?: HeatPlace[] }) {
  if (!heat?.length) return null;
  return (
    <>
      {heat.map((h) => {
        const hot = h.level === 'hetebølge';
        const percent = Math.round((1 - h.factor) * 100);
        return (
          <div key={h.locationId} role="status" className={`flex items-start gap-3 rounded-3xl p-4 ${hot ? 'bg-alert-bg text-alert' : 'bg-surface'}`}>
            <ThermometerSun size={22} aria-hidden className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1">
              <span className="font-semibold">{hot ? `Hetebølge i ${h.name}` : `Varmere enn vanlig i ${h.name}`}</span>
              <span className="block text-sm">
                {deg(h.recent)} i snitt siste 3 dager, normalt {deg(h.normal)}. Vanningsintervallet er {percent} % kortere for {plants(h.plants)} til det kjøles ned.
                {hot && ' Sjekk jorden oftere, og flytt planter som ikke tåler sol bort fra vinduet.'}
              </span>
            </p>
          </div>
        );
      })}
    </>
  );
}
