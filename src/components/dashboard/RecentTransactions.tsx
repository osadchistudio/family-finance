'use client';

import Link from 'next/link';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { ArrowLeft } from 'lucide-react';

interface Transaction {
  id: string;
  date: string;
  description: string;
  amount: string;
  category: {
    name: string;
    icon: string;
    color: string;
  } | null;
}

interface RecentTransactionsProps {
  transactions: Transaction[];
}

export function RecentTransactions({ transactions }: RecentTransactionsProps) {
  if (transactions.length === 0) {
    return (
      <div className="ff-card ff-card-pad">
        <div className="flex items-center justify-between mb-4">
          <h3 className="ff-title text-lg">תנועות אחרונות</h3>
        </div>
        <div className="py-8 text-center text-sm text-[var(--text-2)]">
          אין תנועות להצגה. העלה קבצי תנועות כדי להתחיל.
        </div>
      </div>
    );
  }

  return (
    <div className="ff-card ff-card-pad">
      <div className="flex items-center justify-between mb-4">
        <h3 className="ff-title text-base sm:text-lg">תנועות אחרונות</h3>
        <Link
          href="/transactions"
          className="ff-button-secondary min-h-[30px] text-xs sm:text-sm"
        >
          לכל התנועות
          <ArrowLeft className="h-4 w-4" />
        </Link>
      </div>
      <div className="space-y-3">
        {transactions.map((tx) => {
          const amount = parseFloat(tx.amount);
          const isExpense = amount < 0;

          return (
            <div
              key={tx.id}
              className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2.5 last:border-0"
            >
              <div className="flex items-center gap-3">
                {tx.category ? (
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-[var(--r-md)] border bg-[var(--surface-sunken)] text-base"
                    style={{ borderColor: tx.category.color }}
                  >
                    {tx.category.icon}
                  </span>
                ) : (
                  <span className="h-8 w-8 rounded-[var(--r-md)] bg-[var(--surface-sunken)]" />
                )}
                <div>
                  <p className="max-w-[37vw] sm:max-w-[200px] truncate text-sm font-medium text-[var(--text-1)]">
                    {tx.description}
                  </p>
                  <p className="text-xs text-[var(--text-3)]">
                    {formatDate(tx.date)}
                    {tx.category && ` · ${tx.category.name}`}
                  </p>
                </div>
              </div>
              <span
                className={`ff-number shrink-0 text-sm font-semibold ${
                  isExpense ? 'text-[var(--crit-fg)]' : 'text-[var(--live-fg)]'
                }`}
              >
                {isExpense ? '' : '+'}{formatCurrency(amount)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
