const israelDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem' });

export function activityMonths(reference: Date) {
  const [year, month] = israelDate.format(reference).split('-').map(Number);
  return Array.from({ length: 12 }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 7)
  );
}

export function countActivity(months: string[], rows: { date: Date }[]) {
  const counts = new Map(months.map(month => [month, 0]));
  for (const row of rows) {
    const key = israelDate.format(row.date).slice(0, 7);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return months.map(month => ({ month, count: counts.get(month) ?? 0 }));
}
