'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LayoutDashboard, Upload, List, CalendarDays, Repeat, FolderOpen, Lightbulb, Settings, Menu, X, LogOut } from 'lucide-react';

const primaryNavigation = [
  { name: 'לוח בקרה', href: '/', icon: LayoutDashboard },
  { name: 'תנועות', href: '/transactions', icon: List },
  { name: 'סיכום חודשי', href: '/monthly-summary', icon: CalendarDays },
  { name: 'הוצאות קבועות', href: '/recurring', icon: Repeat },
];

const secondaryNavigation = [
  { name: 'העלאת קבצים', href: '/upload', icon: Upload },
  { name: 'קטגוריות', href: '/categories', icon: FolderOpen },
  { name: 'טיפים לחיסכון', href: '/tips', icon: Lightbulb },
  { name: 'הגדרות', href: '/settings', icon: Settings },
];

const mobileBottomNavigation = [
  { name: 'לוח בקרה', href: '/', icon: LayoutDashboard },
  { name: 'תנועות', href: '/transactions', icon: List },
  { name: 'סיכום חודשי', href: '/monthly-summary', icon: CalendarDays },
  { name: 'הוצאות קבועות', href: '/recurring', icon: Repeat },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.href = '/login';
    }
  };

  const [previousPath, setPreviousPath] = useState(pathname);
  if (pathname !== previousPath) {
    setPreviousPath(pathname);
    setMobileOpen(false);
  }

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    // Warm up core pages for faster bottom-nav transitions on mobile.
    for (const item of primaryNavigation) {
      router.prefetch(item.href);
    }
  }, [router]);

  const renderNavContent = (items: typeof primaryNavigation | typeof secondaryNavigation) => (
    <nav className="flex-1 space-y-1 p-4">
      {items.map((item) => {
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.name}
            href={item.href}
            className={`flex h-10 items-center gap-3 rounded-[var(--r-md)] px-3 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-[var(--surface-sunken)] text-[var(--text-1)]'
                : 'text-[var(--text-2)] hover:bg-[rgba(31,27,20,0.04)] hover:text-[var(--text-1)]'
            }`}
          >
            <item.icon className={`h-4 w-4 ${isActive ? 'text-[var(--text-1)]' : 'text-[var(--text-2)]'}`} />
            {item.name}
          </Link>
        );
      })}
    </nav>
  );

  const isBottomNavItemActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      {/* Mobile top bar */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-40 h-16 border-b border-[var(--border-subtle)] bg-[var(--surface-raised)] backdrop-blur">
        <div className="h-full px-4 flex items-center justify-between">
          <div>
            <p className="ff-eyebrow">Family Finance</p>
            <h1 className="text-base font-semibold tracking-[-0.01em] text-[var(--text-1)]">ניהול הוצאות</h1>
          </div>
          <button
            onClick={() => setMobileOpen(true)}
            className="ff-icon-shell h-9 w-9 hover:bg-[var(--surface-sunken)]"
            aria-label="פתח תפריט"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Mobile overlay */}
      {mobileOpen && (
        <button
          className="lg:hidden fixed inset-0 z-50 bg-[rgba(31,27,20,0.38)]"
          onClick={() => setMobileOpen(false)}
          aria-label="סגור תפריט"
        />
      )}

      {/* Mobile drawer */}
      <aside
        className={`lg:hidden fixed left-0 top-0 z-[60] h-screen w-[82%] max-w-72 border-r border-[var(--border-default)] bg-[var(--surface-raised)] shadow-[0_24px_64px_-16px_rgba(31,27,20,0.28)] transform transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
            <div>
              <p className="ff-eyebrow">Family Finance</p>
              <h2 className="text-base font-semibold tracking-[-0.01em] text-[var(--text-1)]">ניהול הוצאות</h2>
            </div>
            <button
              onClick={() => setMobileOpen(false)}
              className="ff-icon-shell h-9 w-9 hover:bg-[var(--surface-sunken)]"
              aria-label="סגור תפריט"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {renderNavContent(secondaryNavigation)}
          <div className="space-y-3 border-t border-[var(--border-subtle)] p-4">
            <button
              onClick={handleLogout}
              className="ff-button-secondary w-full"
            >
              <LogOut className="h-4 w-4" />
              התנתק
            </button>
            <p className="text-center text-xs text-[var(--text-3)]">
              Family Finance v1.0
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile bottom navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--surface-raised)] px-1 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur">
        <ul className="grid grid-cols-4 gap-1">
          {mobileBottomNavigation.map((item) => {
            const isActive = isBottomNavItemActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`flex min-h-[4.5rem] flex-col items-center justify-center rounded-[var(--r-md)] px-1 py-2 text-center transition-colors ${
                    isActive
                      ? 'bg-[var(--surface-sunken)] text-[var(--text-1)]'
                      : 'text-[var(--text-2)] hover:bg-[rgba(31,27,20,0.04)] hover:text-[var(--text-1)]'
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  <span className="mt-1 max-w-full whitespace-normal text-[10px] font-medium leading-tight">
                    {item.name}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Desktop sidebar */}
      <aside className="hidden lg:block fixed right-0 top-0 z-40 h-screen w-64 border-l border-[var(--border-subtle)] bg-[var(--surface-raised)] backdrop-blur">
        <div className="flex h-full flex-col">
          <div className="flex h-20 items-center border-b border-[var(--border-subtle)] px-6">
            <div>
              <p className="ff-eyebrow">Family Finance</p>
              <h1 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[var(--text-1)]">ניהול הוצאות</h1>
            </div>
          </div>
          {renderNavContent([...primaryNavigation, ...secondaryNavigation])}
          <div className="space-y-3 border-t border-[var(--border-subtle)] p-4">
            <button
              onClick={handleLogout}
              className="ff-button-secondary w-full"
            >
              <LogOut className="h-4 w-4" />
              התנתק
            </button>
            <p className="text-center text-xs text-[var(--text-3)]">
              Family Finance v1.0
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
