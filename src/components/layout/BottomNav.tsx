'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Leaf, History, Settings, Stethoscope } from 'lucide-react';

const tabs = [
  { href: '/', label: 'Hjem', icon: Home },
  { href: '/planter', label: 'Planter', icon: Leaf },
  { href: '/diagnose', label: 'Diagnose', icon: Stethoscope },
  { href: '/logg', label: 'Logg', icon: History },
  { href: '/innstillinger', label: 'Innstillinger', icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Hovednavigasjon" className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-[#D4E0CC] shadow-[0_-2px_8px_rgba(0,0,0,0.06)]">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {tabs.map(({ href, label, icon: Icon }) => {
          const isActive = href === '/' ? pathname === '/' : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className="flex flex-col items-center justify-center gap-0.5 flex-1 py-2 transition-colors"
            >
              <Icon
                size={22}
                aria-hidden="true"
                className={isActive ? 'text-[#2D5016]' : 'text-[#8FA882]'}
                strokeWidth={isActive ? 2.5 : 1.8}
              />
              <span
                className={`text-[10px] font-medium ${isActive ? 'text-[#2D5016]' : 'text-[#8FA882]'}`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
