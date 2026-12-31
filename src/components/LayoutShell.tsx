'use client';

import { usePathname } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { ScrollToTopButton } from '@/components/ui/ScrollToTopButton';

interface LayoutShellProps {
  children: React.ReactNode;
}

export function LayoutShell({ children }: LayoutShellProps) {
  const pathname = usePathname();
  const isLoginPage = pathname === '/login';

  return (
    <div className="min-h-screen bg-[var(--surface-page)]">
      {!isLoginPage && <>
        <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-1 focus:right-2 focus:z-50 focus:bg-white focus:p-3">דילוג לתוכן</a>
        <Sidebar />
      </>}
      <main id="content" className={`flex-1 px-4 sm:px-6 lg:px-8 ${isLoginPage ? 'py-8' : 'pt-20 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:py-8 lg:mr-60'}`}>
        <div className="max-w-[1420px] mx-auto">
          {children}
        </div>
      </main>
      {!isLoginPage && <ScrollToTopButton />}
    </div>
  );
}
