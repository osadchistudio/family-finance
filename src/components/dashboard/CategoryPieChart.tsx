'use client';

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { formatCurrency } from '@/lib/formatters';

interface CategoryData {
  name: string;
  value: number;
  color: string;
  icon: string;
}

interface CategoryPieChartProps {
  data: CategoryData[];
  averageIncome: number;
}

const MAX_PIE_SEGMENTS = 8;

export function CategoryPieChart({ data, averageIncome }: CategoryPieChartProps) {
  const pieBase = data.slice(0, MAX_PIE_SEGMENTS);
  const remainingValue = data
    .slice(MAX_PIE_SEGMENTS)
    .reduce((sum, category) => sum + category.value, 0);
  const pieData = remainingValue > 0
    ? [
      ...pieBase,
      { name: 'אחר', value: remainingValue, color: '#B4AC9E', icon: '' },
    ]
    : pieBase;

  if (data.length === 0) {
    return (
      <div className="ff-card ff-card-pad">
        <h3 className="ff-title mb-3 text-base sm:mb-4 sm:text-lg">ממוצע הוצאות חודשי לפי קטגוריה</h3>
        <div className="flex h-[220px] items-center justify-center text-sm text-[var(--text-2)] sm:h-64">
          אין נתונים להצגה
        </div>
      </div>
    );
  }

  return (
    <div className="ff-card ff-card-pad">
      <h3 className="ff-title mb-1 text-base sm:text-lg">ממוצע הוצאות חודשי לפי קטגוריה</h3>
      <p className="mb-3 text-xs text-[var(--text-2)] sm:mb-4 sm:text-sm">
        פריסת כל הקטגוריות ואחוז מתוך ממוצע ההכנסה החודשית
      </p>
      <div className="flex flex-col md:flex-row xl:flex-col 2xl:flex-row gap-4">
        <div className="w-full md:w-1/2 xl:w-full 2xl:w-1/2 h-[220px] sm:h-64">
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 240, height: 220 }}>
            <PieChart>
              <Pie
                data={pieData}
                isAnimationActive={false}
                cx="50%"
                cy="50%"
                innerRadius={42}
                outerRadius={72}
                paddingAngle={2}
                dataKey="value"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => `${formatCurrency(Number(value))} בממוצע לחודש`}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #D6E0E6',
                  borderRadius: '12px',
                  direction: 'rtl'
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="w-full md:w-1/2 xl:w-full 2xl:w-1/2 flex flex-col justify-center">
          <div className="space-y-2 max-h-[220px] sm:max-h-64 overflow-y-auto pr-1">
            {data.map((category) => {
              const incomeShare = averageIncome > 0
                ? (category.value / averageIncome) * 100
                : null;

              return (
                <div key={category.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    <span className="text-xs text-[var(--text-2)] sm:text-sm">{category.icon} {category.name}</span>
                  </div>
                  <div className="text-left">
                    <p className="ff-number text-xs font-medium sm:text-sm">{formatCurrency(category.value)}</p>
                    <p className="text-xs text-[var(--text-3)]">
                      {incomeShare === null ? '—' : `${incomeShare.toFixed(1)}% מהכנסה`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
