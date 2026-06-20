import { PageHeader } from '@/components/layout/PageHeader';
import Link from 'next/link';
import { MapPin, Sprout, Flower2, Settings, Thermometer } from 'lucide-react';

const links = [
  { href: '/innstillinger/lokasjoner', label: 'Lokasjoner og soner', icon: MapPin },
  { href: '/innstillinger/potter', label: 'Potter', icon: Sprout },
  { href: '/innstillinger/gjodsel', label: 'Gjødsel', icon: Flower2 },
  { href: '/innstillinger/app', label: 'App-innstillinger', icon: Settings },
  { href: '/innstillinger/netatmo', label: 'Netatmo', icon: Thermometer },
];

export default function InnstillingerPage() {
  return (
    <>
      <PageHeader title="Innstillinger" />
      <div className="p-4 space-y-2">
        {links.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex items-center gap-3 bg-white rounded-xl px-4 py-3.5 shadow-sm border border-[#D4E0CC]"
          >
            <Icon size={20} className="text-[#7BAE4F]" />
            <span className="text-[#2D5016] font-medium">{label}</span>
            <span className="ml-auto text-[#8FA882]">›</span>
          </Link>
        ))}
      </div>
    </>
  );
}
