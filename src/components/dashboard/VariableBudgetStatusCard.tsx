'use client';

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Target } from 'lucide-react';
import { formatCurrency } from '@/lib/formatters';

export interface VariableBudgetAlert {
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  planned: number;
  actual: number;
  remaining: number;
  utilizationPercent: number;
  severity: 'warning' | 'over';
}

export interface VariableBudgetStatus {
  hasPlan: boolean;
  periodKey: string;
  periodLabel: string;
  updatedAt: string;
  plannedTotal: number;
  actualTotal: number;
  remainingTotal: number;
  utilizationPercent: number;
  projectedTotal: number;
  projectedRemaining: number;
  projectedUtilizationPercent: number;
  averageDailyActual: number;
  plannedDailyAllowanceRemaining: number | null;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  paceStatus: 'on-track' | 'warning' | 'over';
  warningCount: number;
  overCount: number;
  alerts: VariableBudgetAlert[];
}

interface VariableBudgetStatusCardProps {
  status: VariableBudgetStatus;
}

function formatPercent(value: number) {
  if (!Number.isFinite(value)) return '0%';
  return `${value.toFixed(0)}%`;
}

export function VariableBudgetStatusCard({ status }: VariableBudgetStatusCardProps) {
  if (!status.hasPlan) {
    return (
      <div className="ff-card ff-card-pad border-[var(--pub-bg)]">
        <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="ff-title text-base sm:text-lg">עמידה בתקציב משתנות</h3>
          <p className="mt-1 text-sm text-[var(--text-2)]">תקופה נוכחית: {status.periodLabel}</p>
          <p className="mt-3 text-sm text-[var(--text-2)]">עדיין לא הוגדר תקציב משתנות לתקופה הזו, ולכן אין תחזית שימושית לקצב הנוכחי</p>
        </div>
          <div className="ff-icon-shell ff-icon-pub h-10 w-10">
            <Target className="h-5 w-5" />
          </div>
        </div>

        <div className="mt-4">
          <Link
            href="/monthly-summary"
            className="ff-button-primary"
          >
            הגדר תקציב חודשי
          </Link>
        </div>
      </div>
    );
  }

  const visibleAlerts = status.alerts.slice(0, 4);
  const hasAlerts = status.alerts.length > 0;
  const progressWidth = Math.max(0, Math.min(100, status.utilizationPercent));
  const projectedProgressWidth = Math.max(0, Math.min(100, status.projectedUtilizationPercent));
  const forecastToneClass =
    status.paceStatus === 'over'
      ? 'border-[var(--crit-bg)] bg-[var(--crit-bg)] text-[var(--crit-fg)]'
      : status.paceStatus === 'warning'
        ? 'border-[var(--pen-bg)] bg-[var(--pen-bg)] text-[var(--pen-fg)]'
        : 'border-[var(--live-bg)] bg-[var(--live-bg)] text-[var(--live-fg)]';
  const forecastTitle =
    status.paceStatus === 'over'
      ? 'בקצב הנוכחי צפויה חריגה'
      : status.paceStatus === 'warning'
        ? 'בקצב הנוכחי התקציב בסיכון'
        : 'בקצב הנוכחי אתה על המסלול';
  const forecastDescription =
    status.paceStatus === 'over'
      ? 'אם הקצב היומי יישאר דומה, התקופה צפויה להסתיים מעל התקציב שתוכנן'
      : status.paceStatus === 'warning'
        ? 'יש עדיין סיכוי להישאר במסגרת, אבל כדאי לעקוב מקרוב אחרי הקצב בימים הקרובים'
        : 'התחזית הנוכחית מראה שסביר שתסיים את התקופה בתוך המסגרת המתוכננת';

  return (
    <div className="ff-card ff-card-pad">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="ff-title text-base sm:text-lg">עמידה בתקציב משתנות</h3>
          <p className="mt-1 text-sm text-[var(--text-2)]">תקופה נוכחית: {status.periodLabel}</p>
        </div>
        <div className="ff-icon-shell ff-icon-pub h-10 w-10">
          <Target className="h-5 w-5" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
        <div className="ff-subtle-card p-3">
          <p className="ff-label">תקציב</p>
          <p className="ff-number mt-1 text-lg font-semibold">{formatCurrency(status.plannedTotal)}</p>
        </div>
        <div className="ff-subtle-card p-3">
          <p className="ff-label">הוצאות בפועל</p>
          <p className="ff-number mt-1 text-lg font-semibold text-[var(--crit-fg)]">{formatCurrency(status.actualTotal)}</p>
        </div>
        <div className="ff-subtle-card p-3">
          <p className="ff-label">מרווח נותר</p>
          <p className={`ff-number mt-1 text-lg font-semibold ${status.remainingTotal >= 0 ? 'text-[var(--live-fg)]' : 'text-[var(--crit-fg)]'}`}>
            {status.remainingTotal >= 0 ? '' : '-'}{formatCurrency(Math.abs(status.remainingTotal))}
          </p>
        </div>
        <div className="ff-subtle-card p-3">
          <p className="ff-label">ניצול עד כה</p>
          <p className={`ff-number mt-1 text-lg font-semibold ${status.utilizationPercent > 100 ? 'text-[var(--crit-fg)]' : 'text-[var(--text-1)]'}`}>
            {formatPercent(status.utilizationPercent)}
          </p>
        </div>
      </div>

      <div className="ff-progress-track mt-3">
        <div
          className={`ff-progress-fill ${status.utilizationPercent > 100 ? 'bg-[var(--crit-bar)]' : status.utilizationPercent >= 85 ? 'bg-[var(--pen-bar)]' : 'bg-[var(--live-bar)]'}`}
          style={{ width: `${progressWidth}%` }}
        />
      </div>

      <div className={`mt-4 rounded-lg border p-3 ${forecastToneClass}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">{forecastTitle}</p>
            <p className="mt-1 text-xs opacity-90">{forecastDescription}</p>
          </div>
          <div className="rounded-full bg-[var(--surface-raised)] px-3 py-1 text-xs font-semibold">
            עוד {status.remainingDays} ימים
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[var(--r-lg)] border border-white/60 bg-[var(--surface-raised)] p-3">
            <p className="ff-label">תחזית סוף תקופה</p>
            <p className="ff-number mt-1 text-lg font-semibold">{formatCurrency(status.projectedTotal)}</p>
          </div>
          <div className="rounded-[var(--r-lg)] border border-white/60 bg-[var(--surface-raised)] p-3">
            <p className="ff-label">פער צפוי מול התקציב</p>
            <p className={`ff-number mt-1 text-lg font-semibold ${status.projectedRemaining >= 0 ? 'text-[var(--live-fg)]' : 'text-[var(--crit-fg)]'}`}>
              {status.projectedRemaining >= 0 ? '' : '-'}
              {formatCurrency(Math.abs(status.projectedRemaining))}
            </p>
          </div>
          <div className="rounded-[var(--r-lg)] border border-white/60 bg-[var(--surface-raised)] p-3">
            <p className="ff-label">קצב משתנות יומי</p>
            <p className="ff-number mt-1 text-lg font-semibold">{formatCurrency(status.averageDailyActual)}</p>
          </div>
          <div className="rounded-[var(--r-lg)] border border-white/60 bg-[var(--surface-raised)] p-3">
            <p className="ff-label">מסגרת יומית נותרת</p>
            <p
              className={`ff-number mt-1 text-lg font-semibold ${
                status.plannedDailyAllowanceRemaining === null
                  ? 'text-[var(--text-1)]'
                  : status.plannedDailyAllowanceRemaining >= 0
                    ? 'text-[var(--live-fg)]'
                    : 'text-[var(--crit-fg)]'
              }`}
            >
              {status.plannedDailyAllowanceRemaining === null
                ? 'התקופה הסתיימה'
                : status.plannedDailyAllowanceRemaining >= 0
                  ? formatCurrency(status.plannedDailyAllowanceRemaining)
                  : `-${formatCurrency(Math.abs(status.plannedDailyAllowanceRemaining))}`}
            </p>
          </div>
        </div>

        <div className="ff-progress-track mt-3 bg-[var(--surface-raised)]">
          <div
            className={`ff-progress-fill ${
              status.projectedUtilizationPercent > 100
                ? 'bg-[var(--crit-bar)]'
                : status.projectedUtilizationPercent >= 90
                  ? 'bg-[var(--pen-bar)]'
                  : 'bg-[var(--live-bar)]'
            }`}
            style={{ width: `${projectedProgressWidth}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-[var(--text-2)]">
          התחזית מבוססת על {status.elapsedDays} ימים שכבר עברו מתוך {status.totalDays} בתקופה · שימוש צפוי {formatPercent(status.projectedUtilizationPercent)}
        </p>
      </div>

      {hasAlerts ? (
        <div className="mt-4 rounded-[var(--r-lg)] border border-[var(--pen-bg)] bg-[var(--pen-bg)] p-3">
          <div className="mb-2 flex items-center gap-2 text-[var(--pen-fg)]">
            <AlertTriangle className="h-4 w-4" />
            <p className="text-sm font-medium">
              התראות בזמן אמת · {status.overCount} חריגה · {status.warningCount} מתקרב לתקרה
            </p>
          </div>
          <div className="space-y-2">
            {visibleAlerts.map((alert) => (
              <div key={alert.categoryId} className="flex items-center justify-between gap-2 text-sm">
                <p className="truncate text-[var(--text-1)]">
                  {alert.categoryIcon} {alert.categoryName}
                </p>
                <p className={`ff-number shrink-0 font-medium ${alert.severity === 'over' ? 'text-[var(--crit-fg)]' : 'text-[var(--pen-fg)]'}`}>
                  {formatCurrency(alert.actual)} / {formatCurrency(alert.planned)}
                </p>
              </div>
            ))}
            {status.alerts.length > visibleAlerts.length && (
              <p className="text-xs text-[var(--pen-fg)]">ועוד {status.alerts.length - visibleAlerts.length} קטגוריות</p>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-2 rounded-[var(--r-lg)] border border-[var(--live-bg)] bg-[var(--live-bg)] p-3 text-[var(--live-fg)]">
          <CheckCircle2 className="h-4 w-4" />
          <p className="text-sm">כרגע אין קטגוריות משתנות שחורגות או מתקרבות לתקרה שהוגדרה</p>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <Link
          href="/monthly-summary"
          className="ff-button-secondary"
        >
          ניהול תקציב משתנות
        </Link>
        {status.updatedAt && (
          <p className="text-xs text-[var(--text-3)]">
            עודכן: {new Date(status.updatedAt).toLocaleDateString('he-IL')}
          </p>
        )}
      </div>
    </div>
  );
}
