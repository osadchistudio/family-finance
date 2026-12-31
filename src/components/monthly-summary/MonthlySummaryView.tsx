'use client';

import { useMemo, useState } from 'react';
import { MonthCard, MonthSummaryData } from './MonthCard';
import { MonthDetail } from './MonthDetail';
import { SummaryCard } from '@/components/dashboard/SummaryCard';
import { ExpenseChart } from '@/components/dashboard/ExpenseChart';
import { CategoryExpenseTrendChart } from './CategoryExpenseTrendChart';
import { VariableBudgetPlanner } from './VariableBudgetPlanner';
import Link from 'next/link';
import { PeriodMode } from '@/lib/period-utils';

interface CategoryBreakdownItem {
  id: string;
  name: string;
  value: number;
  color: string;
  icon: string;
}

interface CategoryOption {
  id: string;
  name: string;
  icon: string;
  color: string;
}

interface BudgetPlanSnapshot {
  periodKey: string;
  updatedAt: string;
  items: Record<string, number>;
}

interface BudgetPeriodOption {
  key: string;
  label: string;
  subLabel: string;
  isCurrent: boolean;
}

interface MonthlySummaryViewProps {
  months: MonthSummaryData[];
  categoryBreakdowns: Record<string, CategoryBreakdownItem[]>;
  categoryOptions: CategoryOption[];
  expenseCategoryOptions: CategoryOption[];
  budgetPeriodOptions: BudgetPeriodOption[];
  initialBudgetPlansByPeriod: Record<string, BudgetPlanSnapshot>;
  periodMode: PeriodMode;
}

export function MonthlySummaryView({
  months,
  categoryBreakdowns,
  categoryOptions,
  expenseCategoryOptions,
  budgetPeriodOptions,
  initialBudgetPlansByPeriod,
  periodMode,
}: MonthlySummaryViewProps) {
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const monthsByNewest = useMemo(
    () => [...months].sort((a, b) => b.monthKey.localeCompare(a.monthKey)),
    [months]
  );

  const monthsWithData = useMemo(() => monthsByNewest.filter((m) => m.transactionCount > 0), [monthsByNewest]);
  const completeMonthsWithData = useMemo(
    () => monthsWithData.filter((month) => month.isDataComplete),
    [monthsWithData]
  );
  const monthsUsedForAverages = completeMonthsWithData;
  const incompleteMonthsWithData = monthsWithData.length - completeMonthsWithData.length;
  const avgIncome = useMemo(
    () =>
      monthsUsedForAverages.length > 0
        ? monthsUsedForAverages.reduce((sum, month) => sum + month.income, 0) / monthsUsedForAverages.length
        : 0,
    [monthsUsedForAverages]
  );
  const avgExpense = useMemo(
    () =>
      monthsUsedForAverages.length > 0
        ? monthsUsedForAverages.reduce((sum, month) => sum + month.expense, 0) / monthsUsedForAverages.length
        : 0,
    [monthsUsedForAverages]
  );
  const avgBalance = avgIncome - avgExpense;

  const chartData = useMemo(
    () =>
      [...monthsByNewest]
        .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
        .map((month) => ({
          month: month.monthKey,
          monthHebrew: month.chartLabel,
          income: month.income,
          expense: month.expense,
          balance: month.balance,
        })),
    [monthsByNewest]
  );

  if (selectedMonth) {
    const monthData = monthsByNewest.find((m) => m.monthKey === selectedMonth);
    if (!monthData) {
      setSelectedMonth(null);
      return null;
    }

    return (
      <MonthDetail
        data={monthData}
        categoryBreakdown={categoryBreakdowns[selectedMonth] || []}
        onBack={() => setSelectedMonth(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--text-2)]">
        <p>תקופות בחישוב הממוצע · {monthsUsedForAverages.length}
          {incompleteMonthsWithData > 0 && ` · תקופות חלקיות שלא נכללו ${incompleteMonthsWithData}`}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/settings" className="ff-button-secondary">שינוי תקופה</Link>
          <a className="ff-button-primary" href="#budget">תכנון תקציב</a>
        </div>
      </div>
      {monthsUsedForAverages.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SummaryCard title="ממוצע הכנסות חודשי" value={avgIncome} type="income" />
          <SummaryCard title="ממוצע הוצאות חודשי" value={avgExpense} type="expense" />
          <SummaryCard title="מאזן חודשי ממוצע" value={avgBalance} type="balance" />
        </div>
      )}
      {monthsUsedForAverages.length === 0 && (
        <p className="ff-card ff-card-pad text-sm">אין מספיק תנועות מהמקורות הצפויים לחישוב ממוצע.</p>
      )}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          {periodMode === 'billing' ? 'סיכום לפי מחזורי חיוב' : 'סיכום לפי חודשים'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {monthsByNewest.map((month) => (
            <MonthCard
              key={month.monthKey}
              data={month}
              onClick={setSelectedMonth}
            />
          ))}
        </div>
      </div>

      <section id="budget" aria-label="תכנון תקציב">
        <VariableBudgetPlanner
          categories={expenseCategoryOptions}
          periodOptions={budgetPeriodOptions}
          initialPlansByPeriod={initialBudgetPlansByPeriod}
          months={months}
          categoryBreakdowns={categoryBreakdowns}
        />
      </section>

      <ExpenseChart data={chartData} />
      <CategoryExpenseTrendChart
        months={months}
        categoryBreakdowns={categoryBreakdowns}
        selectedCategoryIds={selectedCategoryIds}
        categoryOptions={categoryOptions}
        onCategoryChange={setSelectedCategoryIds}
      />

    </div>
  );
}
