'use client';

import { formatCurrency } from '@/lib/formatters';
import { TrendingUp, TrendingDown, Wallet, PiggyBank } from 'lucide-react';

interface SummaryCardProps {
  title: string;
  value: number;
  type: 'income' | 'expense' | 'balance' | 'savings';
  format?: 'currency' | 'number';
  trend?: number;
}

const icons = {
  income: TrendingUp,
  expense: TrendingDown,
  balance: Wallet,
  savings: PiggyBank
};

const tones = {
  income: {
    value: 'text-[var(--live-fg)]',
    icon: 'ff-icon-live',
  },
  expense: {
    value: 'text-[var(--crit-fg)]',
    icon: 'ff-icon-critical',
  },
  balance: {
    value: 'text-[var(--pub-fg)]',
    icon: 'ff-icon-pub',
  },
  savings: {
    value: 'text-[var(--pen-fg)]',
    icon: 'ff-icon-pending',
  },
};

export function SummaryCard({ title, value, type, format = 'currency', trend }: SummaryCardProps) {
  const Icon = icons[type];
  const tone = tones[type];
  const displayValue = format === 'number'
    ? new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 }).format(value)
    : formatCurrency(value);

  return (
    <div className="ff-card ff-card-pad">
      <div className="flex items-center justify-between">
        <div>
          <p className="ff-label">{title}</p>
          <p className={`ff-number mt-2 text-2xl font-medium ${type === 'balance' && value < 0 ? tones.expense.value : tone.value}`}>
            {displayValue}
          </p>
          {trend !== undefined && (
            <p className={`mt-2 text-sm ${trend >= 0 ? 'text-[var(--live-fg)]' : 'text-[var(--crit-fg)]'}`}>
              {trend >= 0 ? '+' : ''}{trend.toFixed(1)}% מהחודש הקודם
            </p>
          )}
        </div>
        <div className={`ff-icon-shell h-10 w-10 ${tone.icon}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
