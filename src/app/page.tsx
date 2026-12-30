import Link from 'next/link';
import { requirePageSession } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { SummaryCard } from '@/components/dashboard/SummaryCard';
import { ExpenseChart } from '@/components/dashboard/ExpenseChart';
import { CategoryPieChart } from '@/components/dashboard/CategoryPieChart';
import {
  CurrentActionItem,
  CurrentActionItemsCard,
  CurrentActionItemsStatus,
} from '@/components/dashboard/CurrentActionItemsCard';
import {
  CurrentPeriodStatus,
  CurrentPeriodStatusCard,
} from '@/components/dashboard/CurrentPeriodStatusCard';
import { RecentTransactions } from '@/components/dashboard/RecentTransactions';
import {
  VariableBudgetAlert,
  VariableBudgetStatus,
  VariableBudgetStatusCard,
} from '@/components/dashboard/VariableBudgetStatusCard';
import { SmartNudgesCard } from '@/components/dashboard/SmartNudgesCard';
import dayjs from 'dayjs';
import { Decimal } from 'decimal.js';
import { buildPeriodLabels, buildPeriods, PeriodMode, RECENT_AVERAGE_PERIODS } from '@/lib/period-utils';
import { getPeriodModeSetting } from '@/lib/system-settings';
import { getVariableBudgetPlan } from '@/lib/variable-budget';
import {
  aggregateTransactionsByPeriod,
  buildAverageCategoryBreakdown,
  buildMonthlyTrends,
  selectPeriodsForAverages,
} from '@/lib/analytics';
import { getSmartNudgesStatus } from '@/lib/smart-nudges';

export const dynamic = 'force-dynamic';

interface DashboardAnalytics {
  averageMonthlyIncome: number;
  averageMonthlyExpense: number;
  averageMonthlyBalance: number;
  averageMonthlySavings: number;
  periodsUsedForAverageCount: number;
  incompletePeriodsWithDataCount: number;
  periodLabel: string;
  monthlyTrends: Array<{
    month: string;
    monthHebrew: string;
    income: number;
    expense: number;
    balance: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    value: number;
    color: string;
    icon: string;
  }>;
}

interface RecentTransactionItem {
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

function buildFallbackAnalytics(periodMode: PeriodMode): DashboardAnalytics {
  return {
    averageMonthlyIncome: 0,
    averageMonthlyExpense: 0,
    averageMonthlyBalance: 0,
    averageMonthlySavings: 0,
    periodsUsedForAverageCount: 0,
    incompletePeriodsWithDataCount: 0,
    periodLabel: buildPeriodLabels(periodMode).short,
    monthlyTrends: [],
    categoryBreakdown: [],
  };
}

function buildFallbackBudgetStatus(periodLabel: string, periodKey: string): VariableBudgetStatus {
  return {
    hasPlan: false,
    periodKey,
    periodLabel,
    updatedAt: '',
    plannedTotal: 0,
    actualTotal: 0,
    remainingTotal: 0,
    utilizationPercent: 0,
    projectedTotal: 0,
    projectedRemaining: 0,
    projectedUtilizationPercent: 0,
    averageDailyActual: 0,
    plannedDailyAllowanceRemaining: null,
    totalDays: 0,
    elapsedDays: 0,
    remainingDays: 0,
    paceStatus: 'on-track',
    warningCount: 0,
    overCount: 0,
    alerts: [],
  };
}

function buildFallbackCurrentPeriodStatus(periodMode: PeriodMode): CurrentPeriodStatus {
  const currentPeriod = buildPeriods(periodMode, dayjs(), 1)[0];
  const periodKey = currentPeriod?.key || dayjs().format('YYYY-MM');
  const periodLabel = currentPeriod
    ? `${currentPeriod.label} ${currentPeriod.subLabel}`.trim()
    : periodKey;
  const dateRangeLabel = currentPeriod
    ? `${currentPeriod.startDate.format('DD/MM/YYYY')} - ${currentPeriod.endDate.format('DD/MM/YYYY')}`
    : dayjs().format('DD/MM/YYYY');
  const totalDays = currentPeriod
    ? currentPeriod.endDate.startOf('day').diff(currentPeriod.startDate.startOf('day'), 'day') + 1
    : 0;

  return {
    periodLabel,
    dateRangeLabel,
    income: 0,
    expense: 0,
    balance: 0,
    averageDailyExpense: 0,
    remainingDailyBudget: null,
    totalDays,
    elapsedDays: 0,
    remainingDays: totalDays,
    transactionCount: 0,
    hasAnyData: false,
    expectsBankData: false,
    expectsCreditData: false,
    hasBankData: false,
    hasCreditData: false,
    missingSources: [],
    isPartial: false,
  };
}

function buildFallbackCurrentActionItems(
  currentPeriodStatus: CurrentPeriodStatus,
  budgetStatus: VariableBudgetStatus
): CurrentActionItemsStatus {
  const items: CurrentActionItem[] = [];

  if (currentPeriodStatus.isPartial && currentPeriodStatus.missingSources.length > 0) {
    items.push({
      key: 'missing-sources',
      title: 'חסרים מקורות לתקופה הנוכחית',
      description: `עדיין לא נקלטו ${currentPeriodStatus.missingSources.join(' ו־')} ולכן התמונה חלקית`,
      href: '/upload',
      count: currentPeriodStatus.missingSources.length,
      tone: 'warning',
    });
  }

  const budgetAlertsCount = budgetStatus.warningCount + budgetStatus.overCount;
  if (budgetAlertsCount > 0) {
    items.push({
      key: 'budget-alerts',
      title: 'התראות תקציב משתנות',
      description: `יש ${budgetAlertsCount} קטגוריות שמתקרבות לתקרה או כבר חרגו ממנה`,
      href: '/monthly-summary',
      count: budgetAlertsCount,
      tone: budgetStatus.overCount > 0 ? 'danger' : 'warning',
    });
  }

  return {
    periodLabel: currentPeriodStatus.periodLabel,
    items,
    totalOpenItems: items.reduce((sum, item) => sum + item.count, 0),
  };
}

async function getAnalyticsData(periodMode: PeriodMode): Promise<DashboardAnalytics> {
  const periods = buildPeriods(periodMode, dayjs(), RECENT_AVERAGE_PERIODS);
  const startDate = periods[0].startDate.startOf('day').toDate();
  const endDate = periods[periods.length - 1].endDate.endOf('day').toDate();

  const transactions = await prisma.transaction.findMany({
    where: {
      date: { gte: startDate, lte: endDate },
      isExcluded: false
    },
    select: {
      date: true,
      amount: true,
      category: {
        select: {
          id: true,
          name: true,
          color: true,
          icon: true,
        },
      },
      account: {
        select: {
          institution: true,
        },
      },
    }
  });

  const { periodAggregates, categoryAggregates, requiredSources } = aggregateTransactionsByPeriod(
    transactions,
    periods,
    periodMode
  );
  const { periodKeysWithData, completePeriodKeys } =
    selectPeriodsForAverages(periodAggregates, requiredSources);

  const periodsUsedForAverage = completePeriodKeys;
  const periodsForAverageCount = Math.max(periodsUsedForAverage.length, 1);
  const periodsForDashboard = periods.filter((period) => periodsUsedForAverage.includes(period.key));

  const monthlyTrends = buildMonthlyTrends(periodsForDashboard, periodAggregates);
  const categoryBreakdown = buildAverageCategoryBreakdown(
    categoryAggregates,
    periodsUsedForAverage,
    periodsForAverageCount
  );

  const totalIncome = periodsUsedForAverage.reduce(
    (sum, key) => sum.plus(periodAggregates[key]?.income || 0),
    new Decimal(0)
  );
  const totalExpense = periodsUsedForAverage.reduce(
    (sum, key) => sum.plus(periodAggregates[key]?.expense || 0),
    new Decimal(0)
  );
  const averageMonthlyIncome = periodsUsedForAverage.length > 0
    ? totalIncome.div(periodsForAverageCount).toNumber()
    : 0;
  const averageMonthlyExpense = periodsUsedForAverage.length > 0
    ? totalExpense.div(periodsForAverageCount).toNumber()
    : 0;
  const averageMonthlyBalance = averageMonthlyIncome - averageMonthlyExpense;

  return {
    averageMonthlyIncome,
    averageMonthlyExpense,
    averageMonthlyBalance,
    averageMonthlySavings: Math.max(0, averageMonthlyBalance),
    periodsUsedForAverageCount: periodsUsedForAverage.length,
    incompletePeriodsWithDataCount: Math.max(0, periodKeysWithData.length - completePeriodKeys.length),
    periodLabel: buildPeriodLabels(periodMode).short,
    monthlyTrends,
    categoryBreakdown
  };
}

async function getCurrentPeriodStatus(periodMode: PeriodMode): Promise<CurrentPeriodStatus> {
  const now = dayjs();
  const periods = buildPeriods(periodMode, now, RECENT_AVERAGE_PERIODS);
  const currentPeriod = periods[periods.length - 1];

  if (!currentPeriod) {
    return buildFallbackCurrentPeriodStatus(periodMode);
  }

  try {
    const transactions = await prisma.transaction.findMany({
      where: {
        date: {
          gte: periods[0].startDate.startOf('day').toDate(),
          lte: currentPeriod.endDate.endOf('day').toDate(),
        },
        isExcluded: false,
      },
      select: {
        date: true,
        amount: true,
        account: {
          select: {
            institution: true,
          },
        },
      },
    });

    const { periodAggregates, requiredSources } = aggregateTransactionsByPeriod(
      transactions,
      periods,
      periodMode
    );

    const aggregate = periodAggregates[currentPeriod.key];
    const income = aggregate?.income.toNumber() || 0;
    const expense = aggregate?.expense.toNumber() || 0;
    const transactionCount = aggregate?.transactionCount || 0;
    const hasBankData = (aggregate?.bankCount || 0) > 0;
    const hasCreditData = (aggregate?.creditCount || 0) > 0;

    const totalDays = currentPeriod.endDate.startOf('day').diff(currentPeriod.startDate.startOf('day'), 'day') + 1;
    const elapsedDays = Math.max(
      0,
      Math.min(totalDays, now.startOf('day').diff(currentPeriod.startDate.startOf('day'), 'day') + 1)
    );
    const remainingDays = Math.max(0, currentPeriod.endDate.startOf('day').diff(now.startOf('day'), 'day'));
    const balance = income - expense;
    const averageDailyExpense = elapsedDays > 0 ? expense / elapsedDays : 0;

    const missingSources: string[] = [];
    if (requiredSources.requiresBank && !hasBankData) missingSources.push('עו"ש');
    if (requiredSources.requiresCredit && !hasCreditData) missingSources.push('אשראי');

    return {
      periodLabel: `${currentPeriod.label} ${currentPeriod.subLabel}`.trim(),
      dateRangeLabel: `${currentPeriod.startDate.format('DD/MM/YYYY')} - ${currentPeriod.endDate.format('DD/MM/YYYY')}`,
      income,
      expense,
      balance,
      averageDailyExpense,
      remainingDailyBudget: remainingDays > 0 ? balance / remainingDays : null,
      totalDays,
      elapsedDays,
      remainingDays,
      transactionCount,
      hasAnyData: transactionCount > 0 || income > 0 || expense > 0,
      expectsBankData: requiredSources.requiresBank,
      expectsCreditData: requiredSources.requiresCredit,
      hasBankData,
      hasCreditData,
      missingSources,
      isPartial: missingSources.length > 0,
    };
  } catch (error) {
    console.error('Dashboard current period status load error:', error);
    return buildFallbackCurrentPeriodStatus(periodMode);
  }
}

async function getCurrentActionItems(
  periodMode: PeriodMode,
  currentPeriodStatus: CurrentPeriodStatus,
  budgetStatus: VariableBudgetStatus
): Promise<CurrentActionItemsStatus> {
  const currentPeriod = buildPeriods(periodMode, dayjs(), 1)[0];
  if (!currentPeriod) {
    return buildFallbackCurrentActionItems(currentPeriodStatus, budgetStatus);
  }

  try {
    const recentWindowStart = dayjs().subtract(14, 'day').startOf('day').toDate();

    const [uncategorizedCount, failedUploadsCount] = await Promise.all([
      prisma.transaction.count({
        where: {
          isExcluded: false,
          categoryId: null,
          date: {
            gte: currentPeriod.startDate.startOf('day').toDate(),
            lte: currentPeriod.endDate.endOf('day').toDate(),
          },
        },
      }),
      prisma.fileUpload.count({
        where: {
          status: 'FAILED',
          processedAt: {
            gte: recentWindowStart,
          },
        },
      }),
    ]);

    const items: CurrentActionItem[] = [];

    if (currentPeriodStatus.isPartial && currentPeriodStatus.missingSources.length > 0) {
      items.push({
        key: 'missing-sources',
        title: 'חסרים מקורות לתקופה הנוכחית',
        description: `חסרים ${currentPeriodStatus.missingSources.join(' ו־')} ולכן כדאי להשלים העלאה לפני שמחליטים`,
        href: '/upload',
        count: currentPeriodStatus.missingSources.length,
        tone: 'warning',
      });
    }

    if (uncategorizedCount > 0) {
      items.push({
        key: 'uncategorized',
        title: 'תנועות לא מסווגות',
        description: `יש ${uncategorizedCount} תנועות בתקופה הנוכחית שמחכות לשיוך לקטגוריה`,
        href: '/transactions?categoryId=uncategorized',
        count: uncategorizedCount,
        tone: 'warning',
      });
    }

    if (failedUploadsCount > 0) {
      items.push({
        key: 'failed-uploads',
        title: 'העלאות שנכשלו לאחרונה',
        description: `נמצאו ${failedUploadsCount} העלאות שנכשלו ב־14 הימים האחרונים וכדאי לבדוק אותן`,
        href: '/upload',
        count: failedUploadsCount,
        tone: 'danger',
      });
    }

    const budgetAlertsCount = budgetStatus.warningCount + budgetStatus.overCount;
    if (budgetAlertsCount > 0) {
      items.push({
        key: 'budget-alerts',
        title: 'התראות תקציב משתנות',
        description: `יש ${budgetAlertsCount} קטגוריות שמתקרבות לתקרה או כבר חרגו בתקופה הזו`,
        href: '/monthly-summary',
        count: budgetAlertsCount,
        tone: budgetStatus.overCount > 0 ? 'danger' : 'info',
      });
    }

    return {
      periodLabel: currentPeriodStatus.periodLabel,
      items,
      totalOpenItems: items.reduce((sum, item) => sum + item.count, 0),
    };
  } catch (error) {
    console.error('Dashboard current action items load error:', error);
    return buildFallbackCurrentActionItems(currentPeriodStatus, budgetStatus);
  }
}

async function getRecentTransactions(): Promise<RecentTransactionItem[]> {
  const transactions = await prisma.transaction.findMany({
    where: { isExcluded: false },
    select: {
      id: true,
      date: true,
      description: true,
      amount: true,
      category: {
        select: {
          name: true,
          icon: true,
          color: true,
        },
      },
    },
    orderBy: { date: 'desc' },
    take: 10
  });

  return transactions.map(tx => ({
    id: tx.id,
    date: tx.date.toISOString(),
    description: tx.description,
    amount: tx.amount.toString(),
    category: tx.category ? {
      name: tx.category.name,
      icon: tx.category.icon || '',
      color: tx.category.color || '#888'
    } : null
  }));
}

async function getCurrentVariableBudgetStatus(periodMode: PeriodMode): Promise<VariableBudgetStatus> {
  const now = dayjs();
  const currentPeriod = buildPeriods(periodMode, now, 1)[0];
  const periodKey = currentPeriod?.key || dayjs().format('YYYY-MM');
  const periodLabel = currentPeriod
    ? `${currentPeriod.label} ${currentPeriod.subLabel}`.trim()
    : periodKey;

  try {
    const plan = await getVariableBudgetPlan(periodMode, periodKey);
    const plannedEntries = Object.entries(plan.items || {});
    if (plannedEntries.length === 0) {
      return buildFallbackBudgetStatus(periodLabel, periodKey);
    }

    const plannedCategoryIds = plannedEntries.map(([categoryId]) => categoryId).filter(Boolean);
    if (plannedCategoryIds.length === 0) {
      return buildFallbackBudgetStatus(periodLabel, periodKey);
    }

    const [expensesInPeriod, categories] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          isExcluded: false,
          date: {
            gte: currentPeriod.startDate.startOf('day').toDate(),
            lte: currentPeriod.endDate.endOf('day').toDate(),
          },
          amount: { lt: 0 },
          categoryId: { in: plannedCategoryIds },
        },
        select: {
          categoryId: true,
          amount: true,
        },
      }),
      prisma.category.findMany({
        where: {
          id: { in: plannedCategoryIds },
        },
        select: {
          id: true,
          name: true,
          icon: true,
          color: true,
        },
      }),
    ]);

    const categoryById = new Map(categories.map((category) => [category.id, category]));
    const actualByCategory = new Map<string, number>();

    for (const tx of expensesInPeriod) {
      if (!tx.categoryId) continue;
      const current = actualByCategory.get(tx.categoryId) || 0;
      const numericAmount = Number(tx.amount);
      const amount = Number.isFinite(numericAmount) ? Math.abs(numericAmount) : 0;
      actualByCategory.set(tx.categoryId, current + amount);
    }

    let plannedTotal = 0;
    let actualTotal = 0;
    let warningCount = 0;
    let overCount = 0;
    const alerts: VariableBudgetAlert[] = [];

    for (const [categoryId, planned] of plannedEntries) {
      const actual = actualByCategory.get(categoryId) || 0;
      const utilization = planned > 0 ? (actual / planned) * 100 : 0;
      const remaining = planned - actual;
      const category = categoryById.get(categoryId);
      const severity: VariableBudgetAlert['severity'] | null = utilization >= 100
        ? 'over'
        : utilization >= 85
          ? 'warning'
          : null;

      plannedTotal += planned;
      actualTotal += actual;

      if (severity === 'over') overCount += 1;
      if (severity === 'warning') warningCount += 1;

      if (severity) {
        alerts.push({
          categoryId,
          categoryName: category?.name || 'קטגוריה',
          categoryIcon: category?.icon || '📁',
          categoryColor: category?.color || '#6B7280',
          planned,
          actual,
          remaining,
          utilizationPercent: utilization,
          severity,
        });
      }
    }

    alerts.sort((a, b) => {
      if (b.utilizationPercent !== a.utilizationPercent) {
        return b.utilizationPercent - a.utilizationPercent;
      }
      return b.actual - a.actual;
    });

    const remainingTotal = plannedTotal - actualTotal;
    const utilizationPercent = plannedTotal > 0 ? (actualTotal / plannedTotal) * 100 : 0;
    const totalDays = currentPeriod.endDate.startOf('day').diff(currentPeriod.startDate.startOf('day'), 'day') + 1;
    const elapsedDays = Math.max(
      0,
      Math.min(totalDays, now.startOf('day').diff(currentPeriod.startDate.startOf('day'), 'day') + 1)
    );
    const remainingDays = Math.max(0, currentPeriod.endDate.startOf('day').diff(now.startOf('day'), 'day'));
    const averageDailyActual = elapsedDays > 0 ? actualTotal / elapsedDays : 0;
    const projectedTotal = remainingDays > 0
      ? Number((actualTotal + averageDailyActual * remainingDays).toFixed(2))
      : actualTotal;
    const projectedRemaining = Number((plannedTotal - projectedTotal).toFixed(2));
    const projectedUtilizationPercent = plannedTotal > 0 ? (projectedTotal / plannedTotal) * 100 : 0;
    const plannedDailyAllowanceRemaining = remainingDays > 0
      ? Number((remainingTotal / remainingDays).toFixed(2))
      : null;
    const paceStatus: VariableBudgetStatus['paceStatus'] =
      projectedUtilizationPercent > 100
        ? 'over'
        : projectedUtilizationPercent >= 90
          ? 'warning'
          : 'on-track';

    return {
      hasPlan: true,
      periodKey,
      periodLabel,
      updatedAt: plan.updatedAt,
      plannedTotal,
      actualTotal,
      remainingTotal,
      utilizationPercent,
      projectedTotal,
      projectedRemaining,
      projectedUtilizationPercent,
      averageDailyActual,
      plannedDailyAllowanceRemaining,
      totalDays,
      elapsedDays,
      remainingDays,
      paceStatus,
      warningCount,
      overCount,
      alerts,
    };
  } catch (error) {
    console.error('Dashboard variable budget status error:', error);
    return buildFallbackBudgetStatus(periodLabel, periodKey);
  }
}

export default async function HomePage() {
  await requirePageSession();
  // Never present a disconnected database as zero balances.
  try {
    await prisma.transaction.findFirst({ select: { id: true } });
  } catch {
    return (
      <section role="status" className="ff-card mx-auto mt-12 max-w-lg space-y-4 p-6">
        <h1 className="ff-title text-xl">הנתונים לא זמינים כרגע</h1>
        <p>לא הצלחנו להתחבר למסד הנתונים. אפשר לנסות שוב בעוד כמה רגעים.</p>
        <Link className="ff-button-primary" href="/">ניסיון נוסף</Link>
      </section>
    );
  }
  const periodMode = await getPeriodModeSetting();
  const currentPeriod = buildPeriods(periodMode, dayjs(), 1)[0];
  const fallbackPeriodKey = currentPeriod?.key || dayjs().format('YYYY-MM');
  const fallbackPeriodLabel = currentPeriod
    ? `${currentPeriod.label} ${currentPeriod.subLabel}`.trim()
    : fallbackPeriodKey;

  const [analyticsResult, recentTransactionsResult, budgetStatusResult, currentPeriodStatusResult] = await Promise.allSettled([
    getAnalyticsData(periodMode),
    getRecentTransactions(),
    getCurrentVariableBudgetStatus(periodMode),
    getCurrentPeriodStatus(periodMode),
  ]);

  const analytics = analyticsResult.status === 'fulfilled'
    ? analyticsResult.value
    : buildFallbackAnalytics(periodMode);
  if (analyticsResult.status === 'rejected') {
    console.error('Dashboard analytics load error:', analyticsResult.reason);
  }

  const recentTransactions = recentTransactionsResult.status === 'fulfilled'
    ? recentTransactionsResult.value
    : [];
  if (recentTransactionsResult.status === 'rejected') {
    console.error('Dashboard recent transactions load error:', recentTransactionsResult.reason);
  }

  const budgetStatus = budgetStatusResult.status === 'fulfilled'
    ? budgetStatusResult.value
    : buildFallbackBudgetStatus(fallbackPeriodLabel, fallbackPeriodKey);
  if (budgetStatusResult.status === 'rejected') {
    console.error('Dashboard budget status load error:', budgetStatusResult.reason);
  }

  const currentPeriodStatus = currentPeriodStatusResult.status === 'fulfilled'
    ? currentPeriodStatusResult.value
    : buildFallbackCurrentPeriodStatus(periodMode);
  if (currentPeriodStatusResult.status === 'rejected') {
    console.error('Dashboard current period status load error:', currentPeriodStatusResult.reason);
  }

  const currentActionItems = await getCurrentActionItems(periodMode, currentPeriodStatus, budgetStatus);
  const smartNudges = await getSmartNudgesStatus(periodMode, currentPeriodStatus, budgetStatus);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="ff-card ff-card-pad flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="ff-eyebrow">Dashboard</p>
          <h1 className="ff-title mt-2 text-3xl">לוח בקרה</h1>
        </div>
        <div className="text-sm text-[var(--text-2)] sm:text-left">
          <p className="ff-number text-base font-semibold">{dayjs().format('DD/MM/YYYY')}</p>
          <p>
            ממוצע לפי {analytics.periodsUsedForAverageCount} {periodMode === 'billing' ? 'מחזורים' : 'חודשים'} ({analytics.periodLabel})
            {analytics.incompletePeriodsWithDataCount > 0 && ` · ${analytics.incompletePeriodsWithDataCount} תקופות חלקיות לא נכללו`}
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SummaryCard
          title="ממוצע הכנסות חודשי"
          value={analytics.averageMonthlyIncome}
          type="income"
        />
        <SummaryCard
          title="ממוצע הוצאות חודשי"
          value={analytics.averageMonthlyExpense}
          type="expense"
        />
        <div className="hidden sm:block">
          <SummaryCard
            title="ממוצע יתרה חודשית"
            value={analytics.averageMonthlyBalance}
            type="balance"
          />
        </div>
        <div className="hidden sm:block">
          <SummaryCard
            title="ממוצע חיסכון חודשי"
            value={analytics.averageMonthlySavings}
            type="savings"
          />
        </div>
      </div>

      <CurrentPeriodStatusCard status={currentPeriodStatus} />

      <SmartNudgesCard status={smartNudges} />

      <CurrentActionItemsCard status={currentActionItems} />

      <VariableBudgetStatusCard status={budgetStatus} />

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <ExpenseChart data={analytics.monthlyTrends} />
        <CategoryPieChart
          data={analytics.categoryBreakdown}
          averageIncome={analytics.averageMonthlyIncome}
        />
      </div>

      {/* Recent Transactions */}
      <RecentTransactions transactions={recentTransactions} />
    </div>
  );
}
