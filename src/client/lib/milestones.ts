import {
  Apple,
  ArrowRight,
  Flag,
  GitFork,
  HeartPulse,
  House,
  Scissors,
  ShoppingBag,
  Shovel,
  Split,
  Sprout,
  Stethoscope,
  Trees,
  type LucideIcon,
} from 'lucide-react';

// Maler for «+ Hendelse». Justeringene (temp_adjustments) bestemmes av serveren, se src/server/lib/milestones.ts.

export type MilestoneField = 'zone' | 'pot';

export type MilestoneTemplate = {
  type: string;
  label: string;
  icon: LucideIcon;
  /** Det malen spør om, fordi det endres */
  fields?: MilestoneField[];
  /** Handlinger man kan krysse av; `on` er forhåndsvalgt */
  actions?: { key: string; on?: boolean }[];
  /** Vises i arket, så man vet hva som skjer med planen */
  effect?: string;
};

export const TEMPLATES: MilestoneTemplate[] = [
  {
    type: 'ompottet',
    label: 'Ompottet',
    icon: Shovel,
    fields: ['pot'],
    actions: [{ key: 'ny-jord', on: true }, { key: 'rotbeskåret' }, { key: 'delt' }],
    effect: 'Ingen gjødsling de neste 6 ukene.',
  },
  { type: 'flyttet', label: 'Flyttet', icon: ArrowRight, fields: ['zone'] },
  {
    type: 'tatt-inn',
    label: 'Tatt inn',
    icon: House,
    fields: ['zone'],
    actions: [{ key: 'gravd-opp' }, { key: 'plantet-i-potte' }, { key: 'beskåret' }, { key: 'sjekket-for-skadedyr' }],
    effect: 'Se etter skadedyr de første ukene inne.',
  },
  {
    type: 'plantet-ut',
    label: 'Plantet ut',
    icon: Trees,
    fields: ['zone'],
    actions: [{ key: 'herdet' }],
    effect: 'Litt oftere vanning de neste 2 ukene.',
  },
  { type: 'kraftig-beskåret', label: 'Kraftig beskåret', icon: Scissors, effect: 'Sjeldnere vanning de neste 4 ukene.' },
  { type: 'sådd', label: 'Sådd', icon: Sprout },
  { type: 'kjøpt', label: 'Kjøpt', icon: ShoppingBag },
  { type: 'høstet', label: 'Høstet', icon: Apple },
  { type: 'diagnostisert', label: 'Diagnostisert', icon: Stethoscope },
  { type: 'friskmeldt', label: 'Friskmeldt', icon: HeartPulse },
  { type: 'delt', label: 'Delt', icon: Split },
  { type: 'stikling-tatt', label: 'Stikling tatt', icon: GitFork },
];

export const CUSTOM: MilestoneTemplate = { type: '', label: 'Egen', icon: Flag };

/** Navn på milepæler og handlinger, også eldre typer fra v1 */
const labels: Record<string, string> = {
  ...Object.fromEntries(TEMPLATES.map((t) => [t.type, t.label])),
  diagnostisert: 'Diagnose',
  'sådd-ute': 'Sådd ute',
  'sådd-inne': 'Sådd inne',
  dvale: 'Gikk i dvale',
  våknet: 'Våknet',
  ferdig: 'Ferdig for sesongen',
  arkivert: 'Arkivert',
  gjenopprettet: 'Gjenopprettet',
  'ny-jord': 'Ny jord',
  rotbeskåret: 'Rotbeskåret',
  'gravd-opp': 'Gravd opp',
  'plantet-i-potte': 'Plantet i potte',
  beskåret: 'Beskåret',
  'sjekket-for-skadedyr': 'Sjekket for skadedyr',
  herdet: 'Herdet',
};

export function milestoneLabel(type: string) {
  if (labels[type]) return labels[type];
  const s = type.replace(/-/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const templateFor = (type: string) => TEMPLATES.find((t) => t.type === type);

export const POT_MATERIALS = ['plast', 'terrakotta', 'keramikk', 'tre', 'stoff', 'metall', 'glass', 'annet'] as const;
