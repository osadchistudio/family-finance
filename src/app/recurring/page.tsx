import { requirePageSession } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { RecurringExpensesList } from '@/components/recurring/RecurringExpensesList';
import { Decimal } from 'decimal.js';
import dayjs from 'dayjs';
import { getPeriodModeSetting } from '@/lib/system-settings';
import { buildPeriods, getPeriodKey, PeriodMode, RECENT_AVERAGE_PERIODS } from '@/lib/period-utils';

export const dynamic = 'force-dynamic';

async function getRecurringTransactions() {
  const transactions = await prisma.transaction.findMany({
    where: { isRecurring: true, isExcluded: false },
    select: {
      id: true,
      date: true,
      description: true,
      amount: true,
      categoryId: true,
      notes: true,
      category: {
        select: {
          id: true,
          name: true,
          icon: true,
          color: true,
        },
      },
      account: {
        select: {
          id: true,
          name: true,
          institution: true,
        },
      },
    },
    orderBy: { date: 'desc' }
  });

  return transactions.map(tx => ({
    id: tx.id,
    date: tx.date.toISOString(),
    description: tx.description,
    amount: tx.amount.toString(),
    categoryId: tx.categoryId,
    category: tx.category ? {
      id: tx.category.id,
      name: tx.category.name,
      icon: tx.category.icon || '',
      color: tx.category.color || '#888'
    } : null,
    account: {
      id: tx.account.id,
      name: tx.account.name,
      institution: tx.account.institution
    },
    isRecurring: true,
    notes: tx.notes
  }));
}

async function getIncomeBaseline(periodMode: PeriodMode) {
  const periods = buildPeriods(periodMode, dayjs(), RECENT_AVERAGE_PERIODS);
  const startDate = periods[0].startDate.startOf('day').toDate();
  const endDate = periods[periods.length - 1].endDate.endOf('day').toDate();

  const transactions = await prisma.transaction.findMany({
    where: {
      isExcluded: false,
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
    select: {
      date: true,
      amount: true
    }
  });

  const incomeByMonth: Record<string, Decimal> = {};

  for (const tx of transactions) {
    const amount = new Decimal(tx.amount.toString());
    if (amount.lte(0)) continue;

    const monthKey = getPeriodKey(dayjs(tx.date), periodMode);
    if (!incomeByMonth[monthKey]) {
      incomeByMonth[monthKey] = new Decimal(0);
    }
    incomeByMonth[monthKey] = incomeByMonth[monthKey].plus(amount);
  }

  const incomeMonths = Math.max(1, Object.keys(incomeByMonth).length);
  const totalIncome = Object.values(incomeByMonth).reduce((sum, amount) => sum.plus(amount), new Decimal(0));

  return {
    averageMonthlyIncome: totalIncome.div(incomeMonths).toNumber(),
    incomeMonths
  };
}

export default async function RecurringPage() {
  await requirePageSession();
  const periodMode = await getPeriodModeSetting();
  const [transactions, incomeBaseline] = await Promise.all([
    getRecurringTransactions(),
    getIncomeBaseline(periodMode)
  ]);

  return (
    <div className="space-y-6">
      <div className="ff-card ff-card-pad">
        <p className="ff-eyebrow">Recurring</p>
        <h1 className="ff-title mt-2 text-2xl">הוצאות קבועות</h1>
        <p className="mt-1 text-[var(--text-2)]">
          {transactions.length} תנועות שסומנו כקבועות בהיסטוריה · חישוב בסיס הכנסה לפי 12 {periodMode === 'billing' ? 'מחזורים' : 'חודשים'} אחרונים
        </p>
      </div>

      <RecurringExpensesList
        transactions={transactions}
        averageMonthlyIncome={incomeBaseline.averageMonthlyIncome}
        incomeMonths={incomeBaseline.incomeMonths}
      />
    </div>
  );
}
