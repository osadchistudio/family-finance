'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock3, UploadCloud, WalletCards } from 'lucide-react';

export interface CurrentActionItem {
  key: string;
  title: string;
  description: string;
  href: string;
  count: number;
  tone: 'warning' | 'danger' | 'info';
}

export interface CurrentActionItemsStatus {
  periodLabel: string;
  items: CurrentActionItem[];
  totalOpenItems: number;
}

function toneClasses(tone: CurrentActionItem['tone']) {
  if (tone === 'danger') {
    return {
      card: 'border-[var(--crit-bg)] bg-[var(--crit-bg)]',
      badge: 'bg-[var(--crit-bar)] text-white',
      icon: 'ff-icon-critical',
    };
  }

  if (tone === 'info') {
    return {
      card: 'border-[var(--pub-bg)] bg-[var(--pub-bg)]',
      badge: 'bg-[var(--pub-bar)] text-white',
      icon: 'ff-icon-pub',
    };
  }

  return {
    card: 'border-[var(--pen-bg)] bg-[var(--pen-bg)]',
    badge: 'bg-[var(--pen-bar)] text-white',
    icon: 'ff-icon-pending',
  };
}

function getItemIcon(key: string) {
  switch (key) {
    case 'missing-sources':
      return UploadCloud;
    case 'failed-uploads':
      return Clock3;
    case 'budget-alerts':
      return WalletCards;
    case 'uncategorized':
    default:
      return AlertTriangle;
  }
}

function getActionLabel(key: string) {
  switch (key) {
    case 'missing-sources':
      return 'השלם נתונים';
    case 'failed-uploads':
      return 'בדוק העלאות';
    case 'budget-alerts':
      return 'בדוק תקציב';
    case 'uncategorized':
      return 'שייך תנועות';
    default:
      return 'פתח';
  }
}

export function CurrentActionItemsCard({ status }: { status: CurrentActionItemsStatus }) {
  if (status.items.length === 0) {
    return (
      <div className="ff-card ff-card-pad border-[var(--live-bg)] bg-[var(--live-bg)]">
        <div className="flex items-start gap-3">
          <div className="ff-icon-shell ff-icon-live h-9 w-9">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="ff-title text-base sm:text-lg">לטיפול עכשיו</h3>
            <p className="mt-1 text-sm text-[var(--text-2)]">תקופה נוכחית: {status.periodLabel}</p>
            <p className="mt-3 text-sm text-[var(--live-fg)]">
              אין כרגע משימות פתוחות לטיפול. המצב השוטף של התקופה נראה יציב ומעודכן.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ff-card ff-card-pad">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="ff-title text-base sm:text-lg">לטיפול עכשיו</h3>
          <p className="mt-1 text-sm text-[var(--text-2)]">תקופה נוכחית: {status.periodLabel}</p>
        </div>
        <span className="ff-pill ff-pill-pending w-fit">
          {status.totalOpenItems} נושאים פתוחים
        </span>
      </div>

      <p className="mt-3 text-sm text-[var(--text-2)]">
        אלו הדברים שכדאי לסגור עכשיו כדי שהתמונה של התקופה תהיה מלאה, נקייה וקלה יותר לקבלת החלטות.
      </p>

      <div className="mt-4 grid gap-3">
        {status.items.map((item) => {
          const Icon = getItemIcon(item.key);
          const classes = toneClasses(item.tone);

          return (
            <div
              key={item.key}
              className={`rounded-[var(--r-xl)] border p-4 ${classes.card} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}
            >
              <div className="flex items-start gap-3">
                <div className={`ff-icon-shell h-9 w-9 ${classes.icon}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-[var(--text-1)]">{item.title}</h4>
                    <span className={`inline-flex h-[22px] items-center rounded-full px-2.5 text-[10px] font-semibold ${classes.badge}`}>
                      {item.count}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--text-2)]">{item.description}</p>
                </div>
              </div>

              <Link
                href={item.href}
                className="ff-button-secondary shrink-0"
              >
                {getActionLabel(item.key)}
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
