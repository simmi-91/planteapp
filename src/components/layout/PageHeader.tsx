import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  backHref?: string;
  action?: ReactNode;
}

export function PageHeader({ title, backHref, action }: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-[#F0F4EC] border-b border-[#D4E0CC]">
      <div className="flex items-center h-14 px-4 max-w-lg mx-auto">
        <div className="w-10">
          {backHref && (
            <Link
              href={backHref}
              className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-[#D4E0CC] transition-colors"
            >
              <ChevronLeft size={22} className="text-[#2D5016]" />
            </Link>
          )}
        </div>
        <h1 className="flex-1 text-center text-base font-semibold text-[#2D5016]">{title}</h1>
        <div className="w-10 flex justify-end">{action}</div>
      </div>
    </header>
  );
}
