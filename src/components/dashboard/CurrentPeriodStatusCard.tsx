import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, CalendarDays } from 'lucide-react';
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

export function CurrentPeriodStatusCard({ status }: CurrentPeriodStatusCardProps) {
  const { hasAnyData, income, expense, balance, isPartial } = status;
  const progress = Math.min(100, status.elapsedDays * 100 / Math.max(status.totalDays, 1));
  const dataLabel = !hasAnyData
    ? 'עדיין אין תנועות לתקופה זו'
    : isPartial
      ? `חסרות תנועות ממקור פעיל · ${status.missingSources.join(' ו־')}`
      : `${status.transactionCount.toLocaleString('he-IL')} תנועות בתקופה`;

  return (
    <section aria-label="תמונת מצב לתקופה הנוכחית" className="ff-card grid min-w-0 overflow-hidden md:grid-cols-[40%_1fr]">
      <div className="ff-balance-panel flex flex-col justify-between gap-5 p-5 text-white sm:p-7">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-emerald-50">
          <CalendarDays size={16} />{status.periodLabel}
          <bdi dir="ltr" className="text-xs text-teal-100">{status.dateRangeLabel}</bdi>
        </div>
        <div>
          <h2 className="text-sm font-medium text-teal-50">מאזן לתקופה עד היום</h2>
          <p className="ff-number mt-1 text-[clamp(1.85rem,3.3vw,3.1rem)] leading-tight font-semibold">
            {hasAnyData ? <bdi>{formatCurrency(balance)}</bdi> : '—'}
          </p>
        </div>
        <div>
          <div className="mb-2 flex justify-between gap-2 text-xs text-teal-50">
            <span>יום {status.elapsedDays} מתוך {status.totalDays}</span>
            <span>{status.remainingDays === 0 ? 'היום האחרון' : status.remainingDays === 1 ? 'נותר יום אחד' : `נותרו ${status.remainingDays} ימים`}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-teal-200" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col justify-between gap-5 p-4 sm:p-6">
        <dl className="grid grid-cols-2 gap-3">
          {[{ name: 'הכנסות', value: income, Icon: ArrowDownLeft, tone: 'ff-icon-live' },
            { name: 'הוצאות', value: expense, Icon: ArrowUpRight, tone: 'ff-icon-critical' }].map(({ name, value, Icon, tone }) => (
            <div key={name}>
              <dt className="flex items-center gap-2 text-sm text-[var(--text-2)]">
                <span className={`ff-icon-shell size-8 ${tone}`}><Icon size={18} /></span>{name}
              </dt>
              <dd className="ff-number mt-2 text-[clamp(1.1rem,2vw,1.75rem)] font-semibold">
                {hasAnyData ? formatCurrency(value) : '—'}
              </dd>
            </div>
          ))}
        </dl>
        <dl className="grid grid-cols-2 gap-3 text-[13px] text-[var(--text-2)]">
          <div>
            <dt>הוצאה יומית ממוצעת</dt>
            <dd className="ff-number mt-1 text-base font-medium text-[var(--text-1)]">{hasAnyData ? formatCurrency(status.averageDailyExpense) : '—'}</dd>
          </div>
          <div>
            <dt>מאזן ליום שנותר</dt>
            <dd className="ff-number mt-1 text-base font-medium text-[var(--text-1)]">
              {hasAnyData && !isPartial && status.remainingDailyBudget !== null ? formatCurrency(status.remainingDailyBudget) : '—'}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-sm">
          <span className={isPartial || !hasAnyData ? 'text-[var(--pen-fg)]' : 'text-[var(--text-2)]'}>{dataLabel}</span>
          <Link className="inline-flex items-center gap-1 font-medium text-[var(--brand)] hover:underline" href="/upload#activity">
            בדיקת חודשים וחשבונות <ChevronLeft size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}
