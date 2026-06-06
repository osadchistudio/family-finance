'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, CalendarClock, CreditCard, Landmark, Wallet } from 'lucide-react';
import { formatCurrency } from '@/lib/formatters';

export interface CurrentPeriodStatus {
  periodLabel: string;
  dateRangeLabel: string;
  income: number;
  expense: number;
  balance: number;
  averageDailyExpense: number;
  remainingDailyBudget: number | null;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  transactionCount: number;
  hasAnyData: boolean;
  expectsBankData: boolean;
  expectsCreditData: boolean;
  hasBankData: boolean;
  hasCreditData: boolean;
  missingSources: string[];
  isPartial: boolean;
}

interface CurrentPeriodStatusCardProps {
  status: CurrentPeriodStatus;
}

function SourceBadge({
  label,
  active,
  icon,
}: {
  label: string;
  active: boolean;
  icon: ReactNode;
}) {
  return (
    <span
      className={`inline-flex h-[22px] items-center gap-1.5 rounded-full px-3 text-[10px] font-semibold tracking-[0.04em] ${
        active ? 'bg-[var(--live-bg)] text-[var(--live-fg)]' : 'bg-[var(--pen-bg)] text-[var(--pen-fg)]'
      }`}
    >
      {icon}
      {label}
      <span>{active ? 'קיים' : 'חסר'}</span>
    </span>
  );
}

function Metric({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'income' | 'expense' | 'balance' | 'positive' | 'negative';
}) {
  const toneClass =
    tone === 'income'
      ? 'text-[var(--live-fg)]'
      : tone === 'expense'
        ? 'text-[var(--crit-fg)]'
        : tone === 'balance'
          ? 'text-[var(--pub-fg)]'
          : tone === 'positive'
            ? 'text-[var(--live-fg)]'
            : tone === 'negative'
              ? 'text-[var(--crit-fg)]'
          : 'text-[var(--text-1)]';

  return (
    <div className="ff-subtle-card p-3">
      <p className="ff-label">{label}</p>
      <p className={`ff-number mt-1 text-lg font-semibold ${toneClass}`}>{value}</p>
    </div>
  );
}

function getDataStatus(status: CurrentPeriodStatus) {
  if (!status.hasAnyData) {
    return {
      chipLabel: 'ממתין לנתונים',
      chipClass: 'ff-pill-draft',
      containerClass: 'border-[var(--border-subtle)] bg-[var(--surface-sunken)]',
      icon: <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-[var(--drf-fg)]" />,
      summaryTitle: 'עדיין לא נקלטו תנועות לתקופה הזו',
      summaryBody:
        'ברגע שיעלו עו"ש או אשראי לתקופה הזו, נוכל להתחיל לחשב מצב עדכני ותחזית שימושית',
    };
  }

  if (status.isPartial) {
    return {
      chipLabel: 'חסרים נתונים',
      chipClass: 'ff-pill-pending',
      containerClass: 'border-[var(--pen-bg)] bg-[var(--pen-bg)]',
      icon: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pen-fg)]" />,
      summaryTitle: `התקופה חלקית כרגע: חסר ${status.missingSources.join(' ו־')}`,
      summaryBody:
        'עד שיושלמו כל המקורות הפעילים, כדאי להתייחס למאזן ולקצב ההוצאה כאל תמונה חלקית בלבד',
    };
  }

  return {
    chipLabel: 'נתונים מלאים',
    chipClass: 'ff-pill-live',
    containerClass: 'border-[var(--live-bg)] bg-[var(--live-bg)]',
    icon: <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-[var(--live-fg)]" />,
    summaryTitle: 'כל מקורות הנתונים הפעילים נקלטו לתקופה הזו',
    summaryBody:
      'המאזן, הקצב היומי והמסגרת שנותרה מייצגים כרגע תמונת מצב שאפשר לעבוד איתה',
  };
}

export function CurrentPeriodStatusCard({ status }: CurrentPeriodStatusCardProps) {
  const progressPercent = status.totalDays > 0 ? Math.min(100, (status.elapsedDays / status.totalDays) * 100) : 0;
  const dataStatus = getDataStatus(status);
  const balanceTone = status.balance > 0 ? 'positive' : status.balance < 0 ? 'negative' : 'balance';

  const sourceBadges = [
    status.expectsBankData
      ? {
          key: 'bank',
          label: 'עו"ש',
          active: status.hasBankData,
          icon: <Landmark className="h-3.5 w-3.5" />,
        }
      : null,
    status.expectsCreditData
      ? {
          key: 'credit',
          label: 'אשראי',
          active: status.hasCreditData,
          icon: <CreditCard className="h-3.5 w-3.5" />,
        }
      : null,
  ].filter(Boolean) as Array<{
    key: string;
    label: string;
    active: boolean;
    icon: ReactNode;
  }>;

  return (
    <div className="ff-card ff-card-pad">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[var(--text-1)]">
            <span className="ff-icon-shell h-9 w-9">
              <CalendarClock className="h-4 w-4" />
            </span>
            <h3 className="ff-title text-base sm:text-lg">תמונת מצב לתקופה הנוכחית</h3>
          </div>
          <div className="mt-2">
            <span className={`ff-pill ${dataStatus.chipClass}`}>
              {dataStatus.chipLabel}
            </span>
          </div>
          <p className="mt-2 text-sm text-[var(--text-2)]">{status.periodLabel}</p>
          <p className="mt-1 text-xs text-[var(--text-3)]">{status.dateRangeLabel}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:min-w-[240px]">
          <div className="ff-subtle-card p-3">
            <p className="ff-label">ימים נותרו</p>
            <p className="ff-number mt-1 text-2xl font-semibold text-[var(--pub-fg)]">{status.remainingDays}</p>
          </div>
          <div className="ff-subtle-card p-3">
            <p className="ff-label">תנועות שנקלטו</p>
            <p className="ff-number mt-1 text-2xl font-semibold">{status.transactionCount}</p>
          </div>
        </div>
      </div>

      <div className="ff-progress-track mt-4">
        <div className="ff-progress-fill bg-[var(--pub-bar)]" style={{ width: `${progressPercent}%` }} />
      </div>
      <p className="mt-2 text-xs text-[var(--text-2)]">
        עברו {status.elapsedDays} מתוך {status.totalDays} ימים בתקופה
      </p>

      <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Metric label="הכנסות עד כה" value={formatCurrency(status.income)} tone="income" />
        <Metric label="הוצאות עד כה" value={formatCurrency(status.expense)} tone="expense" />
        <Metric
          label="מאזן עד כה"
          value={status.balance < 0 ? `-${formatCurrency(Math.abs(status.balance))}` : formatCurrency(status.balance)}
          tone={balanceTone}
        />
        <Metric label="קצב הוצאה יומי" value={formatCurrency(status.averageDailyExpense)} tone="neutral" />
      </div>

      <div className="ff-muted-panel mt-3 p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="ff-label">מרווח עד סוף התקופה לפי המצב הנוכחי</p>
            <p className={`ff-number mt-1 text-lg font-semibold ${status.balance >= 0 ? 'text-[var(--live-fg)]' : 'text-[var(--crit-fg)]'}`}>
              {status.balance >= 0 ? formatCurrency(status.balance) : `-${formatCurrency(Math.abs(status.balance))}`}
            </p>
          </div>
          <div className="text-left">
            <p className="ff-label">מסגרת יומית נותרת</p>
            <p
              className={`ff-number mt-1 text-sm font-semibold ${
                status.remainingDailyBudget !== null && status.remainingDailyBudget >= 0
                  ? 'text-[var(--live-fg)]'
                  : 'text-[var(--crit-fg)]'
              }`}
            >
              {status.remainingDailyBudget === null
                ? 'התקופה הסתיימה'
                : status.remainingDailyBudget >= 0
                  ? formatCurrency(status.remainingDailyBudget)
                  : `-${formatCurrency(Math.abs(status.remainingDailyBudget))}`}
            </p>
          </div>
        </div>
      </div>

      <div className={`mt-4 rounded-lg border p-3 ${dataStatus.containerClass}`}>
        <div className="flex items-start gap-2">
          {dataStatus.icon}
          <div className="w-full">
            <p className="text-sm font-medium text-[var(--text-1)]">{dataStatus.summaryTitle}</p>
            <p className="mt-1 text-xs text-[var(--text-2)]">{dataStatus.summaryBody}</p>

            {sourceBadges.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {sourceBadges.map((badge) => (
                  <SourceBadge
                    key={badge.key}
                    label={badge.label}
                    active={badge.active}
                    icon={badge.icon}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
