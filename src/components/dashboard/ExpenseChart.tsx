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
      <div className="h-[200px] sm:h-56" dir="ltr">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 800, height: 220 }}
        >
          <AreaChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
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
            <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF0" />
            <XAxis
              dataKey="monthHebrew"
              reversed={false}
              tick={{ fontSize: 11, fill: '#556779' }}
              tickLine={false}
              axisLine={false}
              minTickGap={12}
            />
            <YAxis
              tickFormatter={(value) => `${(value / 1000).toFixed(0)}K`}
              tick={{ fontSize: 11, fill: '#556779' }}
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
                backgroundColor: '#FFFFFF',
                border: '1px solid #D6E0E6',
                borderRadius: '12px',
                direction: 'rtl'
              }}
            />
            <Area
              isAnimationActive={false}
              type="linear"
              dataKey="income"
              stroke="#138B79"
              strokeWidth={2.5}
              dot={data.length === 1 ? { r: 4 } : false}
              fillOpacity={1}
              fill="url(#colorIncome)"
              name="income"
            />
            <Area
              isAnimationActive={false}
              type="linear"
              dataKey="expense"
              stroke="#DA704B"
              strokeWidth={2.5}
              dot={data.length === 1 ? { r: 4 } : false}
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
          <div className="h-3 w-3 rounded-full bg-[#da704b]" />
          <span className="text-xs text-[var(--text-2)] sm:text-sm">הוצאות</span>
        </div>
      </div>
    </div>
  );
}
