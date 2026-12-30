'use client';

import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { formatCurrency } from '@/lib/formatters';

interface MonthlyData {
  month: string;
  monthHebrew: string;
  income: number;
  expense: number;
  balance: number;
}

interface ExpenseChartProps {
  data: MonthlyData[];
}

export function ExpenseChart({ data }: ExpenseChartProps) {
  if (data.length === 0) {
    return (
      <div className="ff-card ff-card-pad">
        <h3 className="ff-title mb-3 text-base sm:mb-4 sm:text-lg">מגמת הוצאות</h3>
        <div className="flex h-[220px] items-center justify-center text-sm text-[var(--text-2)] sm:h-64">
          אין נתונים להצגה. העלה קבצי תנועות כדי לראות את הגרף.
        </div>
      </div>
    );
  }

  return (
    <div className="ff-card ff-card-pad">
      <h3 className="ff-title mb-3 text-base sm:mb-4 sm:text-lg">מגמת הוצאות והכנסות</h3>
      <div className="h-[220px] sm:h-64" dir="ltr">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 800, height: 220 }}
        >
          <AreaChart data={data} margin={{ top: 8, right: 0, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8AA882" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#8AA882" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#B07B6F" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#B07B6F" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#EDE8DD" />
            <XAxis
              dataKey="monthHebrew"
              reversed={false}
              tick={{ fontSize: 11, fill: '#6B6760' }}
              tickLine={false}
              axisLine={false}
              minTickGap={12}
            />
            <YAxis
              tickFormatter={(value) => `${(value / 1000).toFixed(0)}K`}
              tick={{ fontSize: 11, fill: '#6B6760' }}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <Tooltip
              formatter={(value, name) => [
                formatCurrency(Number(value)),
                name === 'income' ? 'הכנסות' : 'הוצאות'
              ]}
              labelFormatter={(label) => String(label)}
              contentStyle={{
                backgroundColor: '#FBF8F2',
                border: '1px solid #D4CBB7',
                borderRadius: '12px',
                direction: 'rtl'
              }}
            />
            <Area
              type="monotone"
              dataKey="income"
              stroke="#7A9B72"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#colorIncome)"
              name="income"
            />
            <Area
              type="monotone"
              dataKey="expense"
              stroke="#9F6B5F"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#colorExpense)"
              name="expense"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="flex items-center justify-center gap-4 sm:gap-6 mt-3 sm:mt-4">
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-full bg-[var(--live-dot)]" />
          <span className="text-xs text-[var(--text-2)] sm:text-sm">הכנסות</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-full bg-[var(--crit-dot)]" />
          <span className="text-xs text-[var(--text-2)] sm:text-sm">הוצאות</span>
        </div>
      </div>
    </div>
  );
}
