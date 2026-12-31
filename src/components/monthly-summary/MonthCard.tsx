'use client';

import { formatCurrency } from '@/lib/formatters';
import { TrendingUp, TrendingDown, Receipt } from 'lucide-react';

export interface MonthSummaryData {
  monthKey: string; // YYYY-MM
  label: string;
  subLabel: string;
  chartLabel: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  isCurrentPeriod: boolean;
  isDataComplete: boolean;
  missingSources: string[];
  hasBankActivity: boolean;
  hasCreditActivity: boolean;
  income: number;
  expense: number;
  balance: number;
  transactionCount: number;
  topCategories: { name: string; icon: string; color: string; total: number }[];
}

interface MonthCardProps {
  data: MonthSummaryData;
  onClick: (monthKey: string) => void;
}

export function MonthCard({ data, onClick }: MonthCardProps) {
  return (
    <button
      onClick={() => onClick(data.monthKey)}
      className={`w-full text-right bg-white rounded-xl shadow-sm p-5 transition-all hover:shadow-md hover:scale-[1.02] cursor-pointer ${
        data.isCurrentPeriod ? 'ring-2 ring-[var(--brand)]' : 'border border-gray-100'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900">{data.label}</h3>
          <p className="text-sm text-gray-500">{data.subLabel}</p>
        </div>
        {data.isCurrentPeriod && (
          <span className="px-2 py-1 text-xs font-medium text-[var(--brand-dark)] bg-[var(--live-bg)] rounded-full">
            תקופה נוכחית
          </span>
        )}
      </div>

      {/* Income / Expense */}
      <div className="space-y-2 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-green-500" />
            <span className="text-sm text-gray-600">הכנסות</span>
          </div>
          <span className="text-sm font-semibold text-[var(--live-fg)]">
            {data.transactionCount ? formatCurrency(data.income) : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <TrendingDown className="h-4 w-4 text-red-500" />
            <span className="text-sm text-gray-600">הוצאות</span>
          </div>
          <span className="text-sm font-semibold text-[var(--crit-fg)]">
            {data.transactionCount ? formatCurrency(data.expense) : '—'}
          </span>
        </div>
      </div>

      {/* Balance */}
      <div className="border-t border-[var(--border-subtle)] pt-3 mb-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">מאזן</span>
          <span className={`text-base font-bold ${data.balance >= 0 ? 'text-[var(--live-fg)]' : 'text-[var(--crit-fg)]'}`}>
            {data.transactionCount ? formatCurrency(data.balance) : '—'}
          </span>
        </div>
      </div>

      {/* Transaction count */}
      <div className="flex items-center gap-1.5 text-[var(--text-3)] mb-3">
        <Receipt className="h-3.5 w-3.5" />
        <span className="text-xs">{data.transactionCount} תנועות</span>
      </div>

      {!data.isDataComplete && data.missingSources.length > 0 && (
        <div className="mb-3">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2 py-1 text-xs">
            ⚠️ חסר: {data.missingSources.join(', ')}
          </span>
        </div>
      )}

      {/* Top categories */}
      {data.topCategories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {data.topCategories.slice(0, 3).map((cat, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs"
              style={{ backgroundColor: cat.color + '20', color: cat.color }}
            >
              {cat.icon} {cat.name}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}
