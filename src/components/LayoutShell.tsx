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
      {!isLoginPage && <Sidebar />}
      <main className={`flex-1 px-3 py-4 sm:p-8 ${isLoginPage ? '' : 'pt-20 pb-24 sm:pb-8 lg:pt-8 lg:pb-8 lg:mr-64'}`}>
        <div className="max-w-[1700px] mx-auto">
          {children}
        </div>
      </main>
      {!isLoginPage && <ScrollToTopButton />}
    </div>
  );
}
