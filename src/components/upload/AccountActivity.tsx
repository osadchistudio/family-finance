import Link from 'next/link';
import { CreditCard, Landmark } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { isCreditInstitution } from '@/lib/period-utils';
import { activityMonths, countActivity } from '@/lib/account-activity';

const shortMonth = new Intl.DateTimeFormat('he-IL', { month: 'short', timeZone: 'UTC' });
const date = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem' });

export async function AccountActivity() {
  const months = activityMonths(new Date());
  // Include a day of padding for local month boundaries. The counter uses Israel time.
  const since = new Date(Date.parse(`${months.at(-1)}-01T00:00:00Z`) - 86400000);
  const accounts = await prisma.account.findMany({
    orderBy: { name: 'asc' },
    select: {
      id: true, name: true, institution: true,
      transactions: {
        where: { isExcluded: false, date: { gte: since } },
        select: { date: true },
      },
    },
  });
  const latest = await prisma.transaction.groupBy({
    by: ['accountId'], where: { isExcluded: false }, _max: { date: true },
  });
  const lastByAccount = new Map(latest.map(row => [row.accountId, row._max.date]));
  return (
    <section id="activity" className="ff-card ff-card-pad">
      <h2 className="ff-title text-lg">פעילות לפי חשבון</h2>
      <p className="mt-1 text-sm text-[var(--text-2)]">
        מספר התנועות ב־12 החודשים האחרונים לפי תאריך העסקה. לחיצה על מספר תפתח את התנועות באותו חודש.
      </p>
      {!accounts.length && <p className="mt-4 text-sm">החשבונות יופיעו כאן אחרי הייבוא הראשון.</p>}
      <div className="divide-y divide-[var(--border-subtle)]">
        {accounts.map(account => {
          const Icon = isCreditInstitution(account.institution) ? CreditCard : Landmark;
          const last = lastByAccount.get(account.id);
          return (
            <div key={account.id} className="py-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
                <h3 className="flex items-center gap-2 font-medium"><Icon size={18} />{account.name}</h3>
                <span className="text-sm text-[var(--text-2)]">{last ? `תנועה אחרונה ב־${date.format(last)}` : 'אין תנועות'}</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5 md:grid-cols-12">
                {countActivity(months, account.transactions).map(({ month, count }) => {
                  const label = `${shortMonth.format(new Date(month + '-01T00:00Z'))} ${month.slice(2, 4)}`;
                  const cell = 'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg';
                  return count ? (
                    <Link key={month} href={{ pathname: '/transactions', query: { accountId: account.id, month } }}
                      prefetch={false} aria-label={`${account.name} · ${label} · ${count} תנועות`}
                      className={`${cell} bg-[var(--live-bg)] text-[var(--brand-dark)] hover:ring-2 hover:ring-[var(--brand)]`}>
                      <span className="text-xs">{label}</span><strong className="ff-number">{count}</strong>
                    </Link>
                  ) : (
                    <div key={month} className={`${cell} bg-[var(--surface-sunken)] text-[var(--text-2)]`}>
                      <span className="text-xs">{label}</span><span aria-hidden="true">—</span><span className="sr-only">ללא תנועות</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-[13px] text-[var(--text-2)]">מקף מציין שאין תנועות שמורות. גם כשמופיעות תנועות, ייתכן שחלק מהדוחות חסרים.</p>
    </section>
  );
}
