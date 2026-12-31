import { requirePageSession } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { TransactionList } from '@/components/transactions/TransactionList';
import { getPeriodModeSetting } from '@/lib/system-settings';
import { getRecurringSuggestionSnoozes } from '@/lib/recurring-suggestion-snooze';

export const dynamic = 'force-dynamic';

interface TransactionsPageProps {
  searchParams?: Promise<{
    categoryId?: string | string[];
    accountId?: string;
    month?: string;
  }>;
}

async function getTransactions() {
  const transactions = await prisma.transaction.findMany({
    where: { isExcluded: false },
    select: {
      id: true,
      date: true,
      description: true,
      amount: true,
      categoryId: true,
      isAutoCategorized: true,
      isRecurring: true,
      notes: true,
      category: {
        select: {
          id: true,
          name: true,
          icon: true,
          color: true,
          type: true,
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
      color: tx.category.color || '#888',
      type: tx.category.type,
    } : null,
    account: {
      id: tx.account.id,
      name: tx.account.name,
      institution: tx.account.institution
    },
    isAutoCategorized: tx.isAutoCategorized,
    isRecurring: tx.isRecurring,
    notes: tx.notes
  }));
}

async function getCategories() {
  return await prisma.category.findMany({
    orderBy: { sortOrder: 'asc' }
  });
}

async function getAccounts() {
  return await prisma.account.findMany({
    orderBy: { name: 'asc' }
  });
}

export default async function TransactionsPage({ searchParams }: TransactionsPageProps) {
  await requirePageSession();
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const rawCategoryId = resolvedSearchParams?.categoryId;
  const initialCategoryId = Array.isArray(rawCategoryId) ? rawCategoryId[0] : rawCategoryId;
  const [transactions, categories, accounts, periodMode, initialSnoozedSuggestionExpirations] = await Promise.all([
    getTransactions(),
    getCategories(),
    getAccounts(),
    getPeriodModeSetting(),
    getRecurringSuggestionSnoozes(),
  ]);

  const initialAccountId = accounts.find(account => account.id === resolvedSearchParams?.accountId)?.id;
  const rawMonth = resolvedSearchParams?.month;
  const initialMonth = typeof rawMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth) ? rawMonth : undefined;

  return (
    <div className="space-y-5">
      <div className="ff-page-header">
        <div>
          <h1>תנועות</h1>
          <p className="mt-1 text-[var(--text-2)]">
            {transactions.length.toLocaleString('he-IL')} תנועות בכל החשבונות
          </p>
        </div>
      </div>

      <TransactionList
        key={JSON.stringify([initialMonth, initialAccountId, initialCategoryId])}
        initialMonth={initialMonth}
        initialAccountId={initialAccountId}
        transactions={transactions}
        categories={categories}
        accounts={accounts}
        periodMode={periodMode}
        initialCategoryId={initialCategoryId}
        initialSnoozedSuggestionExpirations={initialSnoozedSuggestionExpirations}
      />
    </div>
  );
}
