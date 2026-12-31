'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { LayoutDashboard, Upload, List, CalendarDays, Repeat, FolderOpen, Lightbulb, Settings, Menu, X, LogOut, ChartNoAxesColumnIncreasing } from 'lucide-react';

const main = [
  { name: 'לוח בקרה', short: 'בית', href: '/', icon: LayoutDashboard },
  { name: 'תנועות', short: 'תנועות', href: '/transactions', icon: List },
  { name: 'סיכום חודשי', short: 'סיכום', href: '/monthly-summary', icon: CalendarDays },
  { name: 'ייבוא דוחות', short: 'ייבוא', href: '/upload', icon: Upload },
];

const tools = [
  { name: 'הוצאות קבועות', href: '/recurring', icon: Repeat },
  { name: 'קטגוריות', href: '/categories', icon: FolderOpen },
  { name: 'טיפים לחיסכון', href: '/tips', icon: Lightbulb },
  { name: 'הגדרות', href: '/settings', icon: Settings },
];

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
      <span className="grid size-9 place-items-center rounded-xl bg-[var(--brand)] text-white">
        <ChartNoAxesColumnIncreasing size={23} strokeWidth={3} />
      </span>
      Family Finance
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => { drawer.current?.close(); }, [pathname]);

  const logout = async () => {
    try { await fetch('/api/auth/logout', { method: 'POST' }); }
    finally { window.location.replace(new URL('/login', window.location.origin).href); }
  };

  const navigation = (
    <>
      <nav className="space-y-6 overflow-y-auto px-4 pt-4" aria-label="ניווט ראשי">
        {[main, tools].map((items, index) => (
          <div key={index} className="space-y-1">
            <p className="ff-label px-3 pb-2">{index ? 'ניהול' : 'סקירה'}</p>
            {items.map(({ href, name, icon: Icon }) => (
              <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
                onClick={() => drawer.current?.close()}
                className="ff-nav-link flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px]">
                <Icon size={19} />{name}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-auto p-4">
        <button type="button" onClick={logout} className="ff-nav-link flex w-full items-center gap-3 rounded-lg border-t border-[var(--border-subtle)] px-3 py-3 text-sm">
          <LogOut size={18} />התנתקות
        </button>
      </div>
    </>
  );

  return (
    <>
      <aside className="fixed inset-y-0 right-0 hidden w-60 flex-col border-l border-[var(--border-subtle)] bg-white lg:flex">
        <div className="px-6 py-7"><Brand /></div>
        {navigation}
      </aside>
      <header className="fixed inset-x-0 top-0 z-40 flex h-15 items-center justify-between border-b border-[var(--border-subtle)] bg-white px-4 lg:hidden">
        <Brand />
        <button aria-haspopup="dialog" aria-label="פתיחת תפריט" className="grid size-11 place-items-center" onClick={() => drawer.current?.showModal()}><Menu /></button>
      </header>
      <dialog ref={drawer} aria-label="תפריט" className="fixed inset-y-0 right-0 m-0 h-dvh max-h-none w-72 max-w-[90vw] bg-white text-[var(--text-1)] backdrop:bg-slate-950/40"
        onClick={event => { if (event.target === event.currentTarget) drawer.current?.close(); }}>
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between p-4">
            <Brand />
            <button className="grid size-11 place-items-center" aria-label="סגירת תפריט" onClick={() => drawer.current?.close()}><X size={20} /></button>
          </div>
          {navigation}
        </div>
      </dialog>
      <nav aria-label="גישה מהירה" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--border-subtle)] bg-white px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {main.map(({ href, short, icon: Icon }) => (
          <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
            className="ff-nav-link my-1 flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs">
            <Icon size={20} />{short}
          </Link>
        ))}
      </nav>
    </>
  );
}
