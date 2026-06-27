import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  backHref?: string;
  onBack?: () => void;
  action?: ReactNode;
}

export function PageHeader({ title, backHref, onBack, action }: PageHeaderProps) {
  const backButton = onBack ? (
    <button
      type="button"
      onClick={onBack}
      aria-label="Gå tilbake"
      className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-[#D4E0CC] transition-colors"
    >
      <ChevronLeft size={22} className="text-[#2D5016]" aria-hidden="true" />
    </button>
  ) : backHref ? (
    <Link
      href={backHref}
      aria-label="Gå tilbake"
      className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-[#D4E0CC] transition-colors"
    >
      <ChevronLeft size={22} className="text-[#2D5016]" aria-hidden="true" />
    </Link>
  ) : null;

  return (
    <header className="sticky top-0 z-40 bg-[#F0F4EC] border-b border-[#D4E0CC]">
      <div className="flex items-center h-14 px-4 max-w-lg mx-auto">
        <div className="w-10">{backButton}</div>
        <h1 className="flex-1 text-center text-base font-semibold text-[#2D5016]">{title}</h1>
        <div className="w-10 flex justify-end">{action}</div>
      </div>
    </header>
  );
}
